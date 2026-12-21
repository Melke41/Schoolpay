#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HeadlessBrowser, sleep } from './lib/cdp.mjs';
import { tier1Tests } from './suites/tier1_core.mjs';
import { tier2Tests } from './suites/tier2_boundaries.mjs';
import { tier3Tests } from './suites/tier3_pairwise.mjs';
import { tier4Tests } from './suites/tier4_workflows.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const opts = {
    tier: 'all',
    skipBuildGate: false,
    filter: null,
    json: false,
    reportPath: null,
  };
  for (const arg of argv) {
    if (arg.startsWith('--tier=')) opts.tier = arg.slice(7);
    else if (arg === '--skip-build-gate') opts.skipBuildGate = true;
    else if (arg.startsWith('--filter=')) opts.filter = arg.slice(9).toLowerCase();
    else if (arg.startsWith('--ids=')) opts.ids = arg.slice(6).split(',');
    else if (arg === '--json') opts.json = true;
    else if (arg.startsWith('--report=')) opts.reportPath = arg.slice(9);
  }
  return opts;
}

async function isServerUp(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureFrontendServer(baseUrl) {
  if (await isServerUp(baseUrl)) {
    return { owned: false, stop: async () => {} };
  }
  const parsed = new URL(baseUrl);
  const port = parsed.port || '5173';
  const host = parsed.hostname || '127.0.0.1';
  const frontendDir = path.join(rootDir, 'frontend');

  const proc = spawn('npm', ['run', 'dev', '--', '--host', host, '--port', port, '--strictPort'], {
    cwd: frontendDir,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const start = Date.now();
  while (Date.now() - start < 25_000) {
    if (await isServerUp(baseUrl)) {
      return {
        owned: true,
        stop: async () => {
          proc.kill('SIGTERM');
          await sleep(300);
          try {
            proc.kill('SIGKILL');
          } catch {
            // ignore
          }
        },
      };
    }
    await sleep(300);
  }

  proc.kill('SIGKILL');
  throw new Error(`Timed out starting frontend dev server at ${baseUrl}`);
}

class AssertionError extends Error {
  constructor(msg) {
    super(msg);
    this.name = 'AssertionError';
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const baseUrl = process.env.E2E_BASE_URL || 'http://127.0.0.1:5173';

  let tests = [
    ...tier1Tests,
    ...tier2Tests,
    ...tier3Tests,
    ...tier4Tests,
  ];

  if (opts.tier !== 'all') {
    const tierNum = Number(opts.tier);
    tests = tests.filter((t) => t.tier === tierNum);
  }
  if (opts.ids) {
    tests = tests.filter(t => opts.ids.includes(t.id));
    if (tests.length !== opts.ids.length) throw new Error('Unknown or repeated test ID');
  }
  if (opts.filter) {
    tests = tests.filter(
      (t) =>
        t.id.toLowerCase().includes(opts.filter) ||
        t.name.toLowerCase().includes(opts.filter) ||
        t.feature.toLowerCase().includes(opts.filter)
    );
  }

  if (!opts.json) {
    console.log(`SchoolPay Opaque-Box E2E Suite — Target: ${baseUrl}`);
    console.log(`Selected tests: ${tests.length} (tier=${opts.tier}, skipBuildGate=${opts.skipBuildGate})`);
  }

  const server = await ensureFrontendServer(baseUrl);
  const browser = new HeadlessBrowser(baseUrl);

  const results = [];
  const buildGateCache = {};
  const startedAt = Date.now();

  try {
    await browser.launch();

    const ctx = {
      rootDir,
      baseUrl,
      browser,
      skipBuildGate: opts.skipBuildGate,
      buildGateCache,
      assert(cond, message) {
        if (!cond) throw new AssertionError(message || 'Assertion failed');
      },
    };

    for (const tc of tests) {
      const t0 = Date.now();
      let status = 'PASS';
      let error = null;
      try {
        await tc.run(ctx);
      } catch (err) {
        status = 'FAIL';
        error = err?.message || String(err);
      }
      const durationMs = Date.now() - t0;
      results.push({
        id: tc.id,
        tier: tc.tier,
        feature: tc.feature,
        name: tc.name,
        status,
        durationMs,
        error,
      });
      if (!opts.json) {
        const mark = status === 'PASS' ? '✓' : '✗';
        console.log(`  [${mark}] ${tc.id} (${tc.feature}) ${tc.name} (${durationMs}ms)`);
        if (error) {
          console.log(`      -> ${error.split('\n')[0].slice(0, 260)}`);
        }
      }
    }
  } finally {
    await browser.close();
    await server.stop();
  }

  const totalDurationMs = Date.now() - startedAt;
  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;

  const tierSummary = {};
  for (const tier of [1, 2, 3, 4]) {
    const tr = results.filter((r) => r.tier === tier);
    if (tr.length > 0) {
      tierSummary[`tier${tier}`] = {
        total: tr.length,
        passed: tr.filter((r) => r.status === 'PASS').length,
        failed: tr.filter((r) => r.status === 'FAIL').length,
      };
    }
  }

  const summary = {
    baseUrl,
    total: results.length,
    passed,
    failed,
    durationMs: totalDurationMs,
    tiers: tierSummary,
    results,
  };

  if (opts.reportPath) {
    await fs.writeFile(path.resolve(opts.reportPath), JSON.stringify(summary, null, 2), 'utf8');
  }

  if (opts.json) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log('\n────────────────────────────────────────────────────────────');
    console.log(`Summary: ${passed}/${results.length} passed, ${failed} failed (${(totalDurationMs / 1000).toFixed(1)}s)`);
    for (const [k, v] of Object.entries(tierSummary)) {
      console.log(`  ${k}: ${v.passed}/${v.total} passed (${v.failed} failed)`);
    }
    console.log('────────────────────────────────────────────────────────────');
  }

  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('Fatal E2E runner error:', err);
  process.exit(1);
});
