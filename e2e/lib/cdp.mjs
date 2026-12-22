import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const WebSocket = require('../../frontend/node_modules/ws/index.js');

const DEFAULT_CHROME_PATH = process.env.E2E_CHROME_PATH || '/usr/bin/google-chrome';

export class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    await new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl, { perMessageDeflate: false });
      this.ws = ws;
      ws.once('open', resolve);
      ws.once('error', reject);
      ws.on('message', (raw) => {
        let msg;
        try {
          msg = JSON.parse(raw.toString('utf8'));
        } catch {
          return;
        }
        if (msg.id !== undefined) {
          const entry = this.pending.get(msg.id);
          if (entry) {
            this.pending.delete(msg.id);
            if (msg.error) {
              entry.reject(new Error(`CDP ${entry.method}: ${msg.error.message} (${msg.error.code})`));
            } else {
              entry.resolve(msg.result);
            }
          }
        } else if (msg.method) {
          const handlers = this.listeners.get(msg.method);
          if (handlers) {
            for (const fn of handlers) {
              try {
                fn(msg.params || {});
              } catch {
                // ignore listener errors
              }
            }
          }
        }
      });
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(fn);
    return () => this.listeners.get(method)?.delete(fn);
  }

  once(method, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        off();
        reject(new Error(`Timed out waiting for CDP event ${method}`));
      }, timeoutMs);
      const off = this.on(method, (params) => {
        clearTimeout(timer);
        off();
        resolve(params);
      });
    });
  }

  send(method, params = {}) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error(`CDP socket not open when calling ${method}`));
    }
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    for (const [, entry] of this.pending) {
      entry.reject(new Error('CDP client closed'));
    }
    this.pending.clear();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}

export class HeadlessBrowser {
  constructor(baseUrl) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.proc = null;
    this.userDataDir = null;
    this.debugPort = null;
    this.cdp = null;
    this.apiHandler = null;
    this.initScriptId = null;
    this.pageErrors = [];
    this.consoleErrors = [];
    this.inflightApi = 0;
  }

  async launch() {
    this.userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'schoolpay-e2e-chrome-'));
    const args = [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--disable-background-networking',
      '--disable-extensions',
      '--no-first-run',
      '--no-default-browser-check',
      '--remote-debugging-port=0',
      `--user-data-dir=${this.userDataDir}`,
      'about:blank',
    ];

    this.proc = spawn(DEFAULT_CHROME_PATH, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const wsEndpoint = await new Promise((resolve, reject) => {
      let stderrBuf = '';
      const timer = setTimeout(() => {
        reject(new Error(`Chrome launch timed out. stderr:\n${stderrBuf}`));
      }, 15000);

      const onData = (chunk) => {
        stderrBuf += chunk.toString('utf8');
        const match = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (match) {
          clearTimeout(timer);
          resolve(match[1]);
        }
      };

      this.proc.stderr.on('data', onData);
      this.proc.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`Chrome exited prematurely (${code}). stderr:\n${stderrBuf}`));
      });
    });

    const parsed = new URL(wsEndpoint);
    this.debugPort = parsed.port;

    // Chromium can announce DevTools before the initial page is ready.
    let pageTarget;
    for (let attempt = 0; attempt < 50; attempt++) {
      const listRes = await fetch(`http://127.0.0.1:${this.debugPort}/json/list`);
      pageTarget = (await listRes.json()).find(t => t.type === 'page');
      if (pageTarget?.webSocketDebuggerUrl) break;
      await sleep(100);
    }
    if (!pageTarget?.webSocketDebuggerUrl) {
      throw new Error('Could not find Chrome page target webSocketDebuggerUrl');
    }

    this.cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await this.cdp.connect();

    await this.cdp.send('Page.enable');
    await this.cdp.send('Runtime.enable');
    await this.cdp.send('DOM.enable');
    await this.cdp.send('Network.enable');
    await this.cdp.send('Fetch.enable', {
      patterns: [
        { urlPattern: 'https://api.schoolpay.et/api/*', requestStage: 'Request' },
        { urlPattern: 'http://localhost:8080/*', requestStage: 'Request' },
        { urlPattern: 'http://127.0.0.1:8080/*', requestStage: 'Request' },
      ],
    });

    this.cdp.on('Runtime.exceptionThrown', (params) => {
      const desc =
        params.exceptionDetails?.exception?.description ||
        params.exceptionDetails?.text ||
        'Uncaught runtime exception';
      this.pageErrors.push(desc);
    });

    this.cdp.on('Runtime.consoleAPICalled', (params) => {
      if (params.type === 'error') {
        const text = (params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        if (text) this.consoleErrors.push(text);
      }
    });

    this.cdp.on('Fetch.requestPaused', async (params) => {
      const { requestId, request } = params;
      const reqOrigin = request.headers?.Origin || request.headers?.origin || this.baseUrl;
      const corsHeaders = [
        { name: 'Access-Control-Allow-Origin', value: reqOrigin },
        { name: 'Access-Control-Allow-Credentials', value: 'true' },
        { name: 'Access-Control-Allow-Methods', value: 'GET, POST, PUT, PATCH, DELETE, OPTIONS' },
        { name: 'Access-Control-Allow-Headers', value: 'Content-Type, Authorization, X-Requested-With' },
      ];

      if (request.method === 'OPTIONS') {
        await this.cdp.send('Fetch.fulfillRequest', {
          requestId,
          responseCode: 204,
          responseHeaders: corsHeaders,
          body: '',
        }).catch(() => {});
        return;
      }

      if (!this.apiHandler) {
        await this.cdp.send('Fetch.continueRequest', { requestId }).catch(() => {});
        return;
      }

      this.inflightApi++;
      try {
        const u = new URL(request.url);
        const result = await this.apiHandler({
          method: request.method,
          url: request.url,
          pathname: u.pathname,
          searchParams: u.searchParams,
          headers: request.headers || {},
          postData: request.postData || null,
        });

        if (result === null) {
          await this.cdp.send('Fetch.continueRequest', { requestId }).catch(() => {});
          return;
        }

        const status = result.status ?? 200;
        const contentType = result.contentType || 'application/json';
        const rawBody =
          typeof result.body === 'string'
            ? result.body
            : Buffer.isBuffer(result.body)
              ? result.body
              : JSON.stringify(result.body ?? {});

        const base64Body = Buffer.isBuffer(rawBody)
          ? rawBody.toString('base64')
          : Buffer.from(rawBody, 'utf8').toString('base64');

        await this.cdp.send('Fetch.fulfillRequest', {
          requestId,
          responseCode: status,
          responseHeaders: [
            ...corsHeaders,
            { name: 'Content-Type', value: contentType },
            ...(result.headers || []),
          ],
          body: base64Body,
        }).catch(() => {});
      } catch (err) {
        const errBody = JSON.stringify({ success: false, message: err.message, data: null });
        await this.cdp.send('Fetch.fulfillRequest', {
          requestId,
          responseCode: 500,
          responseHeaders: [...corsHeaders, { name: 'Content-Type', value: 'application/json' }],
          body: Buffer.from(errBody, 'utf8').toString('base64'),
        }).catch(() => {});
      } finally {
        this.inflightApi = Math.max(0, this.inflightApi - 1);
      }
    });
  }

  setApiHandler(fn) {
    this.apiHandler = fn;
  }

  clearErrors() {
    this.pageErrors = [];
    this.consoleErrors = [];
  }

  async setViewport(width, height) {
    const mobile = width < 768;
    await this.cdp.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: mobile ? 2 : 1,
      mobile,
    });
  }

  async setStorageBeforeLoad(entries = {}) {
    if (this.initScriptId) {
      await this.cdp.send('Page.removeScriptToEvaluateOnNewDocument', {
        identifier: this.initScriptId,
      }).catch(() => {});
      this.initScriptId = null;
    }
    const serialized = JSON.stringify(entries);
    const source = `(() => {
      try {
        const fixture = '${crypto.randomUUID()}';
        if (sessionStorage.getItem('fixture')===fixture) return;
        sessionStorage.setItem('fixture',fixture);
        localStorage.clear();
        sessionStorage.removeItem('schoolpay_session');
        const entries = ${serialized};
        for (const [k, v] of Object.entries(entries)) {
          if (v !== null && v !== undefined) {
            (k==='schoolpay_session'?sessionStorage:localStorage).setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
          }
        }
      } catch (e) {}
    })();`;
    const res = await this.cdp.send('Page.addScriptToEvaluateOnNewDocument', { source });
    this.initScriptId = res.identifier;
  }

  async goto(routePath, { waitMs = 600 } = {}) {
    const targetUrl = routePath.startsWith('http') ? routePath : `${this.baseUrl}${routePath}`;
    const loadPromise = this.cdp.once('Page.loadEventFired', 15000).catch(() => null);
    await this.cdp.send('Page.navigate', { url: targetUrl });
    await loadPromise;
    // Seed the first navigation only. Preserve subsequent login and language choices.
    if (this.initScriptId) {
      await this.cdp.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: this.initScriptId });
      this.initScriptId = null;
    }
    await this.waitForAppReady(waitMs);
  }

  async waitForAppReady(extraWaitMs = 500) {
    const start = Date.now();
    // Wait until Loading... spinner disappears and React mounts content
    while (Date.now() - start < 10000) {
      if (this.inflightApi === 0) {
        const ready = await this.evaluate(() => {
          const root = document.getElementById('root');
          if (!root || !root.innerText.trim()) return false;
          const loader = root.querySelector('[role="status"][aria-busy="true"]');
          if (loader && loader.innerText.includes('Loading')) return false;
          return document.readyState === 'complete';
        }).catch(() => false);
        if (ready) break;
      }
      await sleep(100);
    }
    // Wait for fonts and settle animations
    await this.evaluate(() => document.fonts?.ready?.then(() => true)).catch(() => {});
    await sleep(extraWaitMs);
  }

  async evaluate(fn, ...args) {
    const fnStr = fn.toString();
    const argsJson = JSON.stringify(args);
    const expression = `(${fnStr})(...${argsJson})`;
    const res = await this.cdp.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      const msg =
        res.exceptionDetails.exception?.description ||
        res.exceptionDetails.text ||
        'Evaluation error';
      throw new Error(msg);
    }
    return res.result?.value;
  }

  async waitFor(predicateFn, args = [], timeoutMs = 8000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const ok = await this.evaluate(predicateFn, ...args).catch(() => false);
      if (ok) return true;
      await sleep(120);
    }
    throw new Error(`waitFor timed out after ${timeoutMs}ms`);
  }

  async setInputValue(selector, value) {
    const ok = await this.evaluate((sel, val) => {
      const el = document.querySelector(sel);
      if (!el) return false;
      const proto =
        el.tagName === 'SELECT'
          ? HTMLSelectElement.prototype
          : el.tagName === 'TEXTAREA'
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(el, String(val));
      else el.value = String(val);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }, selector, value);
    if (!ok) throw new Error(`Element not found for setInputValue: ${selector}`);
    await sleep(120);
  }

  async clickSelector(selector) {
    const ok = await this.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return false;
      el.click();
      return true;
    }, selector);
    if (!ok) throw new Error(`Element not found for clickSelector: ${selector}`);
    await sleep(150);
  }

  async clickByText(selector, regexStr, flags = 'i') {
    const ok = await this.evaluate((sel, pat, fl) => {
      const re = new RegExp(pat, fl);
      const els = Array.from(document.querySelectorAll(sel));
      const target = els.find((e) => {
        const rect = e.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && re.test((e.textContent || '').trim());
      });
      if (!target) return false;
      target.click();
      return true;
    }, selector, regexStr, flags);
    if (!ok) throw new Error(`No visible element matching ${selector} with /${regexStr}/${flags}`);
    await sleep(200);
  }

  async currentPath() {
    return this.evaluate(() => window.location.pathname + window.location.search);
  }

  async close() {
    if (this.cdp) {
      this.cdp.close();
      this.cdp = null;
    }
    if (this.proc) {
      try {
        this.proc.kill('SIGTERM');
      } catch {
        // ignore
      }
      await new Promise((resolve) => {
        const t = setTimeout(() => {
          try {
            this.proc?.kill('SIGKILL');
          } catch {
            // ignore
          }
          resolve();
        }, 2000);
        this.proc.once('exit', () => {
          clearTimeout(t);
          resolve();
        });
      });
      this.proc = null;
    }
    if (this.userDataDir) {
      await fs.rm(this.userDataDir, { recursive: true, force: true }).catch(() => {});
      this.userDataDir = null;
    }
  }
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
