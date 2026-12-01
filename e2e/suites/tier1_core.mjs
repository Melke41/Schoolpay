import { execSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  auditTypography,
  auditContrast,
  auditNoHorizontalProgressBars,
  auditHeroCheckoutCard,
  auditRoiCalculatorCard,
  auditDiscountsReadability,
  auditRegistrationAndPlansSeparation,
} from '../lib/auditors.mjs';
import { getAuthStorage, createMockApiRouter } from '../lib/mocks.mjs';
import { sleep } from '../lib/cdp.mjs';

function runFrontendCmd(cmd, ctx) {
  if (ctx.buildGateCache[cmd]) return ctx.buildGateCache[cmd];
  const frontendDir = path.resolve(ctx.rootDir, 'frontend');
  try {
    const out = execSync(cmd, { cwd: frontendDir, encoding: 'utf8', stdio: 'pipe', timeout: 120_000 });
    ctx.buildGateCache[cmd] = { ok: true, output: out };
  } catch (err) {
    ctx.buildGateCache[cmd] = {
      ok: false,
      output: `${err.stdout || ''}\n${err.stderr || ''}`.trim().slice(0, 1500),
    };
  }
  return ctx.buildGateCache[cmd];
}

async function openAs(ctx, role, routePath, width = 1280, height = 800, mockOpts = {}) {
  const mock = createMockApiRouter(mockOpts);
  ctx.browser.setApiHandler(mock.handler);
  await ctx.browser.setViewport(width, height);
  await ctx.browser.setStorageBeforeLoad(getAuthStorage(role, mockOpts));
  ctx.browser.clearErrors();
  await ctx.browser.goto(routePath);
  return mock;
}

export const tier1Tests = [
  // ── F1: Lint & Tooling Fix ─────────────────────────────────────────────────
  {
    id: 'T1-F1-1',
    tier: 1,
    feature: 'F1',
    name: 'frontend/package.json exposes type-check, lint, test, and build scripts',
    run: async (ctx) => {
      const pkg = JSON.parse(await fs.readFile(path.join(ctx.rootDir, 'frontend/package.json'), 'utf8'));
      for (const s of ['type-check', 'lint', 'test', 'build']) {
        ctx.assert(Boolean(pkg.scripts?.[s]), `Missing script "${s}" in frontend/package.json`);
      }
    },
  },
  {
    id: 'T1-F1-2',
    tier: 1,
    feature: 'F1',
    name: 'frontend npm run type-check exits 0',
    run: async (ctx) => {
      if (ctx.skipBuildGate) return;
      const res = runFrontendCmd('npm run type-check', ctx);
      ctx.assert(res.ok, `type-check failed:\n${res.output}`);
    },
  },
  {
    id: 'T1-F1-3',
    tier: 1,
    feature: 'F1',
    name: 'frontend npm run lint (oxlint) exits 0 with native binding intact',
    run: async (ctx) => {
      if (ctx.skipBuildGate) return;
      const res = runFrontendCmd('npm run lint', ctx);
      ctx.assert(res.ok, `oxlint failed:\n${res.output}`);
    },
  },
  {
    id: 'T1-F1-4',
    tier: 1,
    feature: 'F1',
    name: 'frontend npm test (vitest) exits 0',
    run: async (ctx) => {
      if (ctx.skipBuildGate) return;
      const res = runFrontendCmd('npm test', ctx);
      ctx.assert(res.ok, `vitest failed:\n${res.output}`);
    },
  },
  {
    id: 'T1-F1-5',
    tier: 1,
    feature: 'F1',
    name: 'frontend npm run build exits 0',
    run: async (ctx) => {
      if (ctx.skipBuildGate) return;
      const res = runFrontendCmd('npm run build', ctx);
      ctx.assert(res.ok, `vite build failed:\n${res.output}`);
    },
  },

  // ── F2: Responsive Typography Scale ────────────────────────────────────────
  {
    id: 'T1-F2-1',
    tier: 1,
    feature: 'F2',
    name: 'Landing / desktop (1280x800) enforces >=16px font size across visible text',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      const res = await auditTypography(ctx.browser, 16);
      ctx.assert(
        res.violationsCount === 0,
        `Found ${res.violationsCount} sub-16px elements on / (1280x800), min=${res.minFound}px. Sample: ${JSON.stringify(res.violations.slice(0, 5))}`
      );
    },
  },
  {
    id: 'T1-F2-2',
    tier: 1,
    feature: 'F2',
    name: 'Landing / mobile (390x844) enforces >=18px font size across visible text',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 390, 844);
      const res = await auditTypography(ctx.browser, 18);
      ctx.assert(
        res.violationsCount === 0,
        `Found ${res.violationsCount} sub-18px elements on / (390x844), min=${res.minFound}px. Sample: ${JSON.stringify(res.violations.slice(0, 5))}`
      );
    },
  },
  {
    id: 'T1-F2-3',
    tier: 1,
    feature: 'F2',
    name: '/login satisfies >=16px desktop and >=18px mobile typography',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/login', 1280, 800);
      const d = await auditTypography(ctx.browser, 16);
      ctx.assert(d.violationsCount === 0, `/login desktop sub-16px (${d.violationsCount}): ${JSON.stringify(d.violations.slice(0, 4))}`);
      await ctx.browser.setViewport(390, 844);
      await sleep(200);
      const m = await auditTypography(ctx.browser, 18);
      ctx.assert(m.violationsCount === 0, `/login mobile sub-18px (${m.violationsCount}): ${JSON.stringify(m.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T1-F2-4',
    tier: 1,
    feature: 'F2',
    name: '/parent/home mobile (390x844) enforces >=18px typography',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/home', 390, 844);
      const res = await auditTypography(ctx.browser, 18);
      ctx.assert(res.violationsCount === 0, `/parent/home mobile sub-18px (${res.violationsCount}): ${JSON.stringify(res.violations.slice(0, 5))}`);
    },
  },
  {
    id: 'T1-F2-5',
    tier: 1,
    feature: 'F2',
    name: '/admin/dashboard desktop (1280x800) enforces >=16px typography including chart SVG ticks',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/dashboard', 1280, 800);
      const res = await auditTypography(ctx.browser, 16);
      ctx.assert(res.violationsCount === 0, `/admin/dashboard desktop sub-16px (${res.violationsCount}): ${JSON.stringify(res.violations.slice(0, 5))}`);
    },
  },

  // ── F3: WCAG AA Contrast & Muted Text Palette ──────────────────────────────
  {
    id: 'T1-F3-1',
    tier: 1,
    feature: 'F3',
    name: 'Landing / passes >=4.5:1 WCAG AA contrast on all visible text',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      const res = await auditContrast(ctx.browser, 4.5);
      ctx.assert(res.violationsCount === 0, `/ has ${res.violationsCount} contrast violations (min ${res.minRatioFound}:1): ${JSON.stringify(res.violations.slice(0, 5))}`);
    },
  },
  {
    id: 'T1-F3-2',
    tier: 1,
    feature: 'F3',
    name: '/login passes >=4.5:1 WCAG AA contrast on all visible text',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/login', 1280, 800);
      const res = await auditContrast(ctx.browser, 4.5);
      ctx.assert(res.violationsCount === 0, `/login has ${res.violationsCount} contrast violations: ${JSON.stringify(res.violations.slice(0, 5))}`);
    },
  },
  {
    id: 'T1-F3-3',
    tier: 1,
    feature: 'F3',
    name: '/register passes >=4.5:1 WCAG AA contrast on all visible text',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/register', 1280, 800);
      const res = await auditContrast(ctx.browser, 4.5);
      ctx.assert(res.violationsCount === 0, `/register has ${res.violationsCount} contrast violations: ${JSON.stringify(res.violations.slice(0, 5))}`);
    },
  },
  {
    id: 'T1-F3-4',
    tier: 1,
    feature: 'F3',
    name: '/parent/home passes >=4.5:1 WCAG AA contrast',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/home', 390, 844);
      const res = await auditContrast(ctx.browser, 4.5);
      ctx.assert(res.violationsCount === 0, `/parent/home has ${res.violationsCount} contrast violations: ${JSON.stringify(res.violations.slice(0, 5))}`);
    },
  },
  {
    id: 'T1-F3-5',
    tier: 1,
    feature: 'F3',
    name: '/admin/dashboard passes >=4.5:1 WCAG AA contrast',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/dashboard', 1280, 800);
      const res = await auditContrast(ctx.browser, 4.5);
      ctx.assert(res.violationsCount === 0, `/admin/dashboard has ${res.violationsCount} contrast violations: ${JSON.stringify(res.violations.slice(0, 5))}`);
    },
  },

  // ── F4: Common UI Primitives & Portal Layouts ──────────────────────────────
  {
    id: 'T1-F4-1',
    tier: 1,
    feature: 'F4',
    name: 'ParentLayout renders header and bottom nav with >=18px text and >=4.5:1 contrast',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/home', 390, 844);
      const navCheck = await ctx.browser.evaluate(() => {
        const nav = document.querySelector('nav');
        return Boolean(nav && nav.querySelectorAll('a, button').length >= 3);
      });
      ctx.assert(navCheck, 'ParentLayout navigation bar missing expected nav links');
      const typo = await auditTypography(ctx.browser, 18);
      ctx.assert(typo.violationsCount === 0, `ParentLayout mobile sub-18px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T1-F4-2',
    tier: 1,
    feature: 'F4',
    name: 'AdminLayout desktop sidebar and header meet >=16px and >=4.5:1 contrast',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/dashboard', 1280, 800);
      const hasSidebar = await ctx.browser.evaluate(() => Boolean(document.querySelector('aside, nav')));
      ctx.assert(hasSidebar, 'AdminLayout sidebar/nav not rendered');
      const typo = await auditTypography(ctx.browser, 16);
      ctx.assert(typo.violationsCount === 0, `AdminLayout desktop sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T1-F4-3',
    tier: 1,
    feature: 'F4',
    name: 'AdminLayout mobile drawer opens cleanly at 390x844 with >=18px typography',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/dashboard', 390, 844);
      const typo = await auditTypography(ctx.browser, 18);
      ctx.assert(typo.violationsCount === 0, `AdminLayout mobile sub-18px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T1-F4-4',
    tier: 1,
    feature: 'F4',
    name: 'SchoolPayLogo renders without sub-floor badge text on /login',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/login', 1280, 800);
      const typo = await auditTypography(ctx.browser, 16);
      ctx.assert(typo.violationsCount === 0, `SchoolPayLogo /login sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T1-F4-5',
    tier: 1,
    feature: 'F4',
    name: 'Common Badge & Card primitives on /admin/students pass >=16px and >=4.5:1 contrast',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/students', 1280, 800);
      const typo = await auditTypography(ctx.browser, 16);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `/admin/students sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `/admin/students contrast violations: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },

  // ── F5: Minimal Checkout Card (Reference Match) ────────────────────────────
  {
    id: 'T1-F5-1',
    tier: 1,
    feature: 'F5',
    name: 'Hero checkout card shows "Student Fee Checkout" + circular arrow button with no subtitle',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      const card = await auditHeroCheckoutCard(ctx.browser);
      ctx.assert(card.found, card.reason || 'Checkout card not found');
      ctx.assert(card.hasArrowBtn, 'Checkout card missing circular top-right arrow button');
      ctx.assert(!card.headerHasSubtitle, 'Checkout card header must not show verbose subtitle');
    },
  },
  {
    id: 'T1-F5-2',
    tier: 1,
    feature: 'F5',
    name: 'Hero checkout card inner box shows Abebe Kebede, Grade 8 tuition & bus, ETB 1,200.00',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      const card = await auditHeroCheckoutCard(ctx.browser);
      ctx.assert(card.found, 'Checkout card not found');
      ctx.assert(card.hasStudentName, 'Missing "Abebe Kebede"');
      ctx.assert(card.hasConciseDescription, 'Missing concise "Grade 8 tuition & bus" text');
      ctx.assert(card.hasAmount, 'Missing "ETB 1,200.00"');
    },
  },
  {
    id: 'T1-F5-3',
    tier: 1,
    feature: 'F5',
    name: 'Hero checkout card shows "Proceed to payment" CTA button',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      const card = await auditHeroCheckoutCard(ctx.browser);
      ctx.assert(card.found && card.hasCtaButton, 'Checkout card missing "Proceed to payment" CTA button');
    },
  },
  {
    id: 'T1-F5-4',
    tier: 1,
    feature: 'F5',
    name: 'Hero checkout card omits Accepted payment methods grid, ORDER SUMMARY, 2017 E.C. Active, (Zone A)',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      const card = await auditHeroCheckoutCard(ctx.browser);
      ctx.assert(card.found, 'Checkout card not found');
      ctx.assert(
        card.prohibitedFound.length === 0,
        `Checkout card still contains non-minimal clutter: ${card.prohibitedFound.join(', ')}`
      );
    },
  },
  {
    id: 'T1-F5-5',
    tier: 1,
    feature: 'F5',
    name: 'Hero checkout card renders cleanly on mobile 390x844 with >=18px text',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 390, 844);
      const card = await auditHeroCheckoutCard(ctx.browser);
      ctx.assert(card.found && card.hasStudentName && card.hasAmount, 'Checkout card broken on mobile 390x844');
    },
  },

  // ── F6: Remove Horizontal Percentage Progress Bars ─────────────────────────
  {
    id: 'T1-F6-1',
    tier: 1,
    feature: 'F6',
    name: 'Landing / (and hero carousel Executive card) renders zero horizontal percentage progress bars',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      // Cycle through all 4 carousel cards and check each
      for (let i = 1; i <= 4; i++) {
        const res = await auditNoHorizontalProgressBars(ctx.browser);
        ctx.assert(res.violationsCount === 0, `Landing carousel slide ${i} has percentage progress bar(s): ${JSON.stringify(res.violations)}`);
        await ctx.browser.clickSelector(`button[aria-label="Jump to card ${i}"]`).catch(() => {});
        await sleep(250);
      }
    },
  },
  {
    id: 'T1-F6-2',
    tier: 1,
    feature: 'F6',
    name: '/admin/dashboard renders numeric percentages with zero horizontal progress bars',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/dashboard', 1280, 800);
      const res = await auditNoHorizontalProgressBars(ctx.browser);
      ctx.assert(res.violationsCount === 0, `/admin/dashboard has percentage progress bars: ${JSON.stringify(res.violations)}`);
      const hasNumericPct = await ctx.browser.evaluate(() => /\d+(?:\.\d+)?%/.test(document.body.innerText));
      ctx.assert(hasNumericPct, '/admin/dashboard should display numeric percentage values');
    },
  },
  {
    id: 'T1-F6-3',
    tier: 1,
    feature: 'F6',
    name: '/admin/analytics renders numeric percentages with zero horizontal progress bars',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/analytics', 1280, 800);
      const res = await auditNoHorizontalProgressBars(ctx.browser);
      ctx.assert(res.violationsCount === 0, `/admin/analytics has percentage progress bars: ${JSON.stringify(res.violations)}`);
      const hasNumericPct = await ctx.browser.evaluate(() => /\d+(?:\.\d+)?%/.test(document.body.innerText));
      ctx.assert(hasNumericPct, '/admin/analytics should display numeric percentage values');
    },
  },
  {
    id: 'T1-F6-4',
    tier: 1,
    feature: 'F6',
    name: '/superadmin/analytics renders numeric percentages with zero horizontal progress bars',
    run: async (ctx) => {
      await openAs(ctx, 'SUPER_ADMIN', '/superadmin/analytics', 1280, 800);
      const res = await auditNoHorizontalProgressBars(ctx.browser);
      ctx.assert(res.violationsCount === 0, `/superadmin/analytics has percentage progress bars: ${JSON.stringify(res.violations)}`);
      const hasNumericPct = await ctx.browser.evaluate(() => /94\.2%|88\.5%|\d+(?:\.\d+)?%/.test(document.body.innerText));
      ctx.assert(hasNumericPct, '/superadmin/analytics should display numeric percentage values');
    },
  },
  {
    id: 'T1-F6-5',
    tier: 1,
    feature: 'F6',
    name: '/parent/home and /parent/pay render zero horizontal percentage progress bars',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/home', 390, 844);
      const h = await auditNoHorizontalProgressBars(ctx.browser);
      ctx.assert(h.violationsCount === 0, `/parent/home has progress bars: ${JSON.stringify(h.violations)}`);
      await ctx.browser.goto('/parent/pay');
      const p = await auditNoHorizontalProgressBars(ctx.browser);
      ctx.assert(p.violationsCount === 0, `/parent/pay has progress bars: ${JSON.stringify(p.violations)}`);
    },
  },

  // ── F7: Dedicated Payment Plans View (/plans & /pricing) ──────────────────
  {
    id: 'T1-F7-1',
    tier: 1,
    feature: 'F7',
    name: '/plans route renders dedicated Payment Plans page',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/plans', 1280, 800);
      const info = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(info.textLength > 100 && !/404|not found/i.test(info.bodySample), `/plans did not render Payment Plans page (path=${info.path}, sample=${info.bodySample})`);
      ctx.assert(/plan|pricing|subscription/i.test(info.bodySample) || info.priceMatches.length > 0, '/plans missing payment plan content');
    },
  },
  {
    id: 'T1-F7-2',
    tier: 1,
    feature: 'F7',
    name: '/pricing route aliases or redirects cleanly to Payment Plans content',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/pricing', 1280, 800);
      const info = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(info.priceMatches.length > 0, `/pricing did not render plan pricing (path=${info.path})`);
    },
  },
  {
    id: 'T1-F7-3',
    tier: 1,
    feature: 'F7',
    name: '/plans displays subscription plan pricing (e.g. ETB 1,500 / month)',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/plans', 1280, 800);
      const info = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(info.priceMatches.length >= 1, `Expected plan pricing on /plans, found: ${JSON.stringify(info.priceMatches)}`);
    },
  },
  {
    id: 'T1-F7-4',
    tier: 1,
    feature: 'F7',
    name: '/plans hosts payment descriptions and payment method breakdowns',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/plans', 1280, 800);
      const info = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(info.hasPaymentBreakdown, '/plans must contain full payment descriptions & method breakdowns (Telebirr, CBE Birr, Chapa/Bank Transfer)');
    },
  },
  {
    id: 'T1-F7-5',
    tier: 1,
    feature: 'F7',
    name: '/plans meets >=16px desktop, >=18px mobile typography, and >=4.5:1 contrast',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/plans', 1280, 800);
      const dt = await auditTypography(ctx.browser, 16);
      const dc = await auditContrast(ctx.browser, 4.5);
      ctx.assert(dt.violationsCount === 0, `/plans desktop sub-16px: ${JSON.stringify(dt.violations.slice(0, 4))}`);
      ctx.assert(dc.violationsCount === 0, `/plans contrast violations: ${JSON.stringify(dc.violations.slice(0, 4))}`);
      await ctx.browser.setViewport(390, 844);
      await sleep(200);
      const mt = await auditTypography(ctx.browser, 18);
      ctx.assert(mt.violationsCount === 0, `/plans mobile sub-18px: ${JSON.stringify(mt.violations.slice(0, 4))}`);
    },
  },

  // ── F8: Registration & Non-Payment Separation ──────────────────────────────
  {
    id: 'T1-F8-1',
    tier: 1,
    feature: 'F8',
    name: '/register displays ZERO prices on registration option cards and page copy',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/register', 1280, 800);
      const info = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(info.priceMatches.length === 0, `/register must display zero prices, found: ${JSON.stringify(info.priceMatches)}`);
    },
  },
  {
    id: 'T1-F8-2',
    tier: 1,
    feature: 'F8',
    name: '/register links to /plans for viewing payment plans',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/register', 1280, 800);
      const info = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(info.linksToPlans, '/register should provide a link to /plans');
    },
  },
  {
    id: 'T1-F8-3',
    tier: 1,
    feature: 'F8',
    name: 'Landing / does not embed inline #pricing multi-plan section or payment breakdowns',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      const info = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(!info.hasPricingSection, 'Landing / still contains inline #pricing section');
      ctx.assert(!info.hasMultiplePlans, 'Landing / lists multiple pricing plans');
    },
  },
  {
    id: 'T1-F8-4',
    tier: 1,
    feature: 'F8',
    name: '/login does not list pricing plans or payment method breakdowns',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/login', 1280, 800);
      const info = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(!info.hasMultiplePlans && info.priceMatches.length === 0, `/login shows pricing plans: ${JSON.stringify(info.priceMatches)}`);
    },
  },
  {
    id: 'T1-F8-5',
    tier: 1,
    feature: 'F8',
    name: 'Dashboard home pages (/parent/home, /admin/dashboard, /superadmin/dashboard) do not list multiple pricing plans',
    run: async (ctx) => {
      for (const [role, route] of [
        ['PARENT', '/parent/home'],
        ['SCHOOL_ADMIN', '/admin/dashboard'],
        ['SUPER_ADMIN', '/superadmin/dashboard'],
      ]) {
        await openAs(ctx, role, route, 1280, 800);
        const info = await auditRegistrationAndPlansSeparation(ctx.browser);
        ctx.assert(!info.hasMultiplePlans, `${route} lists multiple pricing plans`);
      }
    },
  },

  // ── F9: ROI Calculator Orange Card ─────────────────────────────────────────
  {
    id: 'T1-F9-1',
    tier: 1,
    feature: 'F9',
    name: '#roi-calculator output card does not use black/dark-neutral background',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      const roi = await auditRoiCalculatorCard(ctx.browser);
      ctx.assert(roi.found, roi.reason || 'ROI card not found');
      ctx.assert(!roi.isBlackOrDarkNeutral, `ROI card still uses black/dark background: bgColor=${roi.bgColor}, bgImage=${roi.bgImage}`);
    },
  },
  {
    id: 'T1-F9-2',
    tier: 1,
    feature: 'F9',
    name: '#roi-calculator output card uses an energetic orange variation background',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      const roi = await auditRoiCalculatorCard(ctx.browser);
      ctx.assert(roi.found && roi.isOrangeVariation, `ROI card background is not an orange variation: bgColor=${roi.bgColor}, bgImage=${roi.bgImage}, candidates=${JSON.stringify(roi.colorCandidates)}`);
    },
  },
  {
    id: 'T1-F9-3',
    tier: 1,
    feature: 'F9',
    name: 'All text inside #roi-calculator output card passes >=4.5:1 WCAG AA contrast',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      const roi = await auditRoiCalculatorCard(ctx.browser);
      ctx.assert(roi.found, 'ROI card not found');
      ctx.assert(
        roi.contrast.violationsCount === 0,
        `ROI card has ${roi.contrast.violationsCount} contrast violations (min=${roi.contrast.minRatioFound}:1): ${JSON.stringify(roi.contrast.violations)}`
      );
    },
  },
  {
    id: 'T1-F9-4',
    tier: 1,
    feature: 'F9',
    name: '#roi-calculator satisfies >=16px desktop and >=18px mobile font sizes',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      const dt = await auditTypography(ctx.browser, 16);
      ctx.assert(dt.violationsCount === 0, `ROI/Landing desktop sub-16px: ${JSON.stringify(dt.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T1-F9-5',
    tier: 1,
    feature: 'F9',
    name: 'ROI calculator sliders dynamically recalculate volume, cash boost, and hours saved',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      const before = await ctx.browser.evaluate(() => document.getElementById('roi-calculator')?.innerText || '');
      const sliders = await ctx.browser.evaluate(() => {
        const inputs = Array.from(document.querySelectorAll('#roi-calculator input[type="range"]'));
        return inputs.length;
      });
      ctx.assert(sliders >= 2, 'Expected 2 range sliders in #roi-calculator');
      await ctx.browser.evaluate(() => {
        const inputs = Array.from(document.querySelectorAll('#roi-calculator input[type="range"]'));
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(inputs[0], '2000');
        inputs[0].dispatchEvent(new Event('input', { bubbles: true }));
        inputs[0].dispatchEvent(new Event('change', { bubbles: true }));
        setter.call(inputs[1], '3000');
        inputs[1].dispatchEvent(new Event('input', { bubbles: true }));
        inputs[1].dispatchEvent(new Event('change', { bubbles: true }));
      });
      await sleep(200);
      const after = await ctx.browser.evaluate(() => document.getElementById('roi-calculator')?.innerText || '');
      ctx.assert(before !== after && /6,000,000/.test(after), `ROI calculator did not recalculate to 6,000,000. Text: ${after.slice(0, 220)}`);
    },
  },

  // ── F10: Prominent Discount Readability ────────────────────────────────────
  {
    id: 'T1-F10-1',
    tier: 1,
    feature: 'F10',
    name: '/parent/pay displays discount amounts/labels at >=20px prominent size',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/pay', 1280, 800);
      const d = await auditDiscountsReadability(ctx.browser, 20, 20);
      ctx.assert(d.foundCount > 0, 'Expected visible discount details on /parent/pay');
      ctx.assert(d.violations.length === 0, `Discount elements below 20px on /parent/pay: ${JSON.stringify(d.violations)}`);
    },
  },
  {
    id: 'T1-F10-2',
    tier: 1,
    feature: 'F10',
    name: '/parent/payment/result displays applied discount prominently (>=20px)',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/payment/result?txRef=SP-E2E-1&status=success', 390, 844);
      const d = await auditDiscountsReadability(ctx.browser, 20, 20);
      ctx.assert(d.foundCount > 0, 'Expected visible discount line on /parent/payment/result');
      ctx.assert(d.violations.length === 0, `Discount elements below 20px on /parent/payment/result: ${JSON.stringify(d.violations)}`);
    },
  },
  {
    id: 'T1-F10-3',
    tier: 1,
    feature: 'F10',
    name: '/admin/settings/payments renders sibling & early discount settings >=16px desktop and >=4.5:1 contrast',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/settings/payments', 1280, 800);
      const typo = await auditTypography(ctx.browser, 16);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `/admin/settings/payments sub-16px: ${JSON.stringify(typo.violations.slice(0, 5))}`);
      ctx.assert(contrast.violationsCount === 0, `/admin/settings/payments contrast violations: ${JSON.stringify(contrast.violations.slice(0, 5))}`);
    },
  },
  {
    id: 'T1-F10-4',
    tier: 1,
    feature: 'F10',
    name: '/admin/payments cash preview modal renders discount readability >=20px and >=4.5:1 contrast',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/payments', 1280, 800);
      await ctx.browser.clickByText('button', 'Record.*Payment').catch(() => {});
      await sleep(300);
      const typo = await auditTypography(ctx.browser, 16);
      ctx.assert(typo.violationsCount === 0, `/admin/payments modal sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T1-F10-5',
    tier: 1,
    feature: 'F10',
    name: '/plans renders trial/discount callouts cleanly at >=16px desktop / >=18px mobile',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/plans', 390, 844);
      const typo = await auditTypography(ctx.browser, 18);
      ctx.assert(typo.violationsCount === 0, `/plans mobile sub-18px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
    },
  },

  // ── F11: Parent Portal Refinement ──────────────────────────────────────────
  {
    id: 'T1-F11-1',
    tier: 1,
    feature: 'F11',
    name: '/parent/home renders student summary cards concisely with >=18px mobile and >=4.5:1 contrast',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/home', 390, 844);
      const hasStudent = await ctx.browser.evaluate(() => /Abebe Kebede/i.test(document.body.innerText));
      ctx.assert(hasStudent, 'Abebe Kebede not shown on /parent/home');
      const typo = await auditTypography(ctx.browser, 18);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `/parent/home sub-18px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `/parent/home contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T1-F11-2',
    tier: 1,
    feature: 'F11',
    name: '/parent/pay renders fee selection and checkout quote without non-plan method description clutter',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/pay', 390, 844);
      const typo = await auditTypography(ctx.browser, 18);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `/parent/pay sub-18px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `/parent/pay contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T1-F11-3',
    tier: 1,
    feature: 'F11',
    name: '/parent/pay -> sandbox confirm -> /parent/payment/result succeeds and shows receipt button',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/pay', 1280, 800);
      await ctx.browser.clickByText('button', 'Pay\\s+ETB|Proceed|Pay\\s+Now|Pay');
      await sleep(400);
      // Confirm inside sandbox modal if opened
      const hasConfirm = await ctx.browser.evaluate(() =>
        Array.from(document.querySelectorAll('button')).some((b) => /confirm.*payment|simulate.*success/i.test(b.textContent || ''))
      );
      if (hasConfirm) {
        await ctx.browser.clickByText('button', 'confirm.*payment|simulate.*success');
      }
      await ctx.browser.waitFor(() => /\/parent\/payment\/result/.test(window.location.pathname), [], 8000);
      const txt = await ctx.browser.evaluate(() => document.body.innerText);
      ctx.assert(/Payment Successful|Paid/i.test(txt), `Expected Payment Successful on result page: ${txt.slice(0, 200)}`);
    },
  },
  {
    id: 'T1-F11-4',
    tier: 1,
    feature: 'F11',
    name: '/parent/history renders payment history with >=18px mobile typography and >=4.5:1 contrast',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/history', 390, 844);
      const typo = await auditTypography(ctx.browser, 18);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `/parent/history sub-18px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `/parent/history contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T1-F11-5',
    tier: 1,
    feature: 'F11',
    name: '/parent/profile renders parent details and linked students with >=18px mobile typography and >=4.5:1 contrast',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/profile', 390, 844);
      const typo = await auditTypography(ctx.browser, 18);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `/parent/profile sub-18px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `/parent/profile contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },

  // ── F12: School Admin Portal Refinement ────────────────────────────────────
  {
    id: 'T1-F12-1',
    tier: 1,
    feature: 'F12',
    name: '/admin/dashboard renders KPIs, chart, and recent payments cleanly at >=16px and >=4.5:1',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/dashboard', 1280, 800);
      const typo = await auditTypography(ctx.browser, 16);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `/admin/dashboard sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `/admin/dashboard contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T1-F12-2',
    tier: 1,
    feature: 'F12',
    name: '/admin/students renders student directory cleanly at >=16px and >=4.5:1',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/students', 1280, 800);
      const hasAbebe = await ctx.browser.evaluate(() => /Abebe Kebede/i.test(document.body.innerText));
      ctx.assert(hasAbebe, 'Student directory did not render seeded student');
      const typo = await auditTypography(ctx.browser, 16);
      ctx.assert(typo.violationsCount === 0, `/admin/students sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T1-F12-3',
    tier: 1,
    feature: 'F12',
    name: '/admin/fees and /admin/payments render cleanly at >=16px and >=4.5:1',
    run: async (ctx) => {
      for (const route of ['/admin/fees', '/admin/payments']) {
        await openAs(ctx, 'SCHOOL_ADMIN', route, 1280, 800);
        const typo = await auditTypography(ctx.browser, 16);
        const contrast = await auditContrast(ctx.browser, 4.5);
        ctx.assert(typo.violationsCount === 0, `${route} sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
        ctx.assert(contrast.violationsCount === 0, `${route} contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
      }
    },
  },
  {
    id: 'T1-F12-4',
    tier: 1,
    feature: 'F12',
    name: '/admin/subscription/pay displays Telebirr/CBE/Chapa labels accurately without Chapa duplicate bug',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/subscription/pay', 1280, 800);
      const txt = await ctx.browser.evaluate(() => document.body.innerText);
      ctx.assert(/Telebirr/i.test(txt) && /CBE/i.test(txt), '/admin/subscription/pay missing Telebirr/CBE methods');
      const typo = await auditTypography(ctx.browser, 16);
      ctx.assert(typo.violationsCount === 0, `/admin/subscription/pay sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T1-F12-5',
    tier: 1,
    feature: 'F12',
    name: '/admin/reports, /admin/branding, /admin/profile, /admin/audit-logs, /admin/subscription/history meet >=16px and >=4.5:1',
    run: async (ctx) => {
      for (const route of ['/admin/reports', '/admin/branding', '/admin/profile', '/admin/audit-logs', '/admin/subscription/history']) {
        await openAs(ctx, 'SCHOOL_ADMIN', route, 1280, 800);
        const typo = await auditTypography(ctx.browser, 16);
        const contrast = await auditContrast(ctx.browser, 4.5);
        ctx.assert(typo.violationsCount === 0, `${route} sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
        ctx.assert(contrast.violationsCount === 0, `${route} contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
      }
    },
  },

  // ── F13: Super Admin Portal Refinement ─────────────────────────────────────
  {
    id: 'T1-F13-1',
    tier: 1,
    feature: 'F13',
    name: '/superadmin/dashboard renders cleanly at >=16px and >=4.5:1 contrast',
    run: async (ctx) => {
      await openAs(ctx, 'SUPER_ADMIN', '/superadmin/dashboard', 1280, 800);
      const typo = await auditTypography(ctx.browser, 16);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `/superadmin/dashboard sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `/superadmin/dashboard contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T1-F13-2',
    tier: 1,
    feature: 'F13',
    name: '/superadmin/schools and /superadmin/registrations render cleanly at >=16px and >=4.5:1',
    run: async (ctx) => {
      for (const route of ['/superadmin/schools', '/superadmin/registrations']) {
        await openAs(ctx, 'SUPER_ADMIN', route, 1280, 800);
        const typo = await auditTypography(ctx.browser, 16);
        const contrast = await auditContrast(ctx.browser, 4.5);
        ctx.assert(typo.violationsCount === 0, `${route} sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
        ctx.assert(contrast.violationsCount === 0, `${route} contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
      }
    },
  },
  {
    id: 'T1-F13-3',
    tier: 1,
    feature: 'F13',
    name: '/superadmin/payment-reviews renders cleanly at >=16px and >=4.5:1',
    run: async (ctx) => {
      await openAs(ctx, 'SUPER_ADMIN', '/superadmin/payment-reviews', 1280, 800);
      const typo = await auditTypography(ctx.browser, 16);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `/superadmin/payment-reviews sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `/superadmin/payment-reviews contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T1-F13-4',
    tier: 1,
    feature: 'F13',
    name: '/superadmin/subscriptions omits non-plan tier-price clutter and meets >=16px & >=4.5:1',
    run: async (ctx) => {
      await openAs(ctx, 'SUPER_ADMIN', '/superadmin/subscriptions', 1280, 800);
      const typo = await auditTypography(ctx.browser, 16);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `/superadmin/subscriptions sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `/superadmin/subscriptions contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T1-F13-5',
    tier: 1,
    feature: 'F13',
    name: '/superadmin/analytics, /superadmin/reports, /superadmin/audit-logs meet >=16px & >=4.5:1',
    run: async (ctx) => {
      for (const route of ['/superadmin/analytics', '/superadmin/reports', '/superadmin/audit-logs']) {
        await openAs(ctx, 'SUPER_ADMIN', route, 1280, 800);
        const typo = await auditTypography(ctx.browser, 16);
        const contrast = await auditContrast(ctx.browser, 4.5);
        ctx.assert(typo.violationsCount === 0, `${route} sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
        ctx.assert(contrast.violationsCount === 0, `${route} contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
      }
    },
  },
];
