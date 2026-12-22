import { execSync } from 'node:child_process';
import path from 'node:path';
import {
  auditTypography,
  auditContrast,
  auditNoHorizontalProgressBars,
  checkClassExample,
  checkSubscriptionEstimate,
  auditDiscountsReadability,
  auditRegistrationAndPlansSeparation,
} from '../lib/auditors.mjs';
import { getAuthStorage, createMockApiRouter } from '../lib/mocks.mjs';
import { sleep } from '../lib/cdp.mjs';

const ALL_PORTAL_ROUTES = [
  { role: 'ANON', route: '/' },
  { role: 'ANON', route: '/plans' },
  { role: 'ANON', route: '/pricing' },
  { role: 'ANON', route: '/register' },
  { role: 'ANON', route: '/login' },
  { role: 'ANON', route: '/unauthorized' },
  { role: 'PARENT', route: '/parent/home' },
  { role: 'PARENT', route: '/parent/pay' },
  { role: 'PARENT', route: '/parent/history' },
  { role: 'PARENT', route: '/parent/profile' },
  { role: 'PARENT', route: '/parent/payment/result?txRef=SP-E2E-1&status=success' },
  { role: 'SCHOOL_ADMIN', route: '/admin/dashboard' },
  { role: 'SCHOOL_ADMIN', route: '/admin/students' },
  { role: 'SCHOOL_ADMIN', route: '/admin/fees' },
  { role: 'SCHOOL_ADMIN', route: '/admin/payments' },
  { role: 'SCHOOL_ADMIN', route: '/admin/analytics' },
  { role: 'SCHOOL_ADMIN', route: '/admin/reports' },
  { role: 'SCHOOL_ADMIN', route: '/admin/audit-logs' },
  { role: 'SCHOOL_ADMIN', route: '/admin/profile' },
  { role: 'SCHOOL_ADMIN', route: '/admin/branding' },
  { role: 'SCHOOL_ADMIN', route: '/admin/subscription/pay' },
  { role: 'SCHOOL_ADMIN', route: '/admin/subscription/payment/result?txRef=SUB-E2E-201&status=success' },
  { role: 'SCHOOL_ADMIN', route: '/admin/subscription/history' },
  { role: 'SCHOOL_ADMIN', route: '/admin/settings/payments' },
  { role: 'SUPER_ADMIN', route: '/superadmin/dashboard' },
  { role: 'SUPER_ADMIN', route: '/superadmin/schools' },
  { role: 'SUPER_ADMIN', route: '/superadmin/registrations' },
  { role: 'SUPER_ADMIN', route: '/superadmin/payment-reviews' },
  { role: 'SUPER_ADMIN', route: '/superadmin/subscriptions' },
  { role: 'SUPER_ADMIN', route: '/superadmin/analytics' },
  { role: 'SUPER_ADMIN', route: '/superadmin/reports' },
  { role: 'SUPER_ADMIN', route: '/superadmin/audit-logs' },
];

async function openAs(ctx, role, routePath, width = 1280, height = 800, mockOpts = {}) {
  const mock = createMockApiRouter(mockOpts);
  ctx.browser.setApiHandler(mock.handler);
  await ctx.browser.setViewport(width, height);
  await ctx.browser.setStorageBeforeLoad(getAuthStorage(role, mockOpts));
  ctx.browser.clearErrors();
  await ctx.browser.goto(routePath);
  return mock;
}

export const tier4Tests = [
  {
    id: 'T4-01',
    tier: 4,
    feature: 'F5,F7,F8,F9',
    name: 'E2E Journey 1: Class collections -> subscription estimate -> /plans -> /register submission -> REG-777',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      await checkClassExample(ctx);
      await ctx.browser.goto('/plans');
      await checkSubscriptionEstimate(ctx, 650);
      const plansInfo = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(plansInfo.priceMatches.length > 0 && plansInfo.hasPaymentBreakdown, '/plans missing pricing/method breakdown');

      await ctx.browser.goto('/register');
      const regInfo = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(regInfo.priceMatches.length === 0, `/register leaked prices: ${JSON.stringify(regInfo.priceMatches)}`);

      await ctx.browser.setInputValue('#school-region-select', 'Addis Ababa');
      await sleep(250);
      await ctx.browser.setInputValue('#school-city-select', 'Addis Ababa');
      await ctx.browser.evaluate(() => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        const fill = (ph, val) => {
          const el = Array.from(document.querySelectorAll('input')).find((i) => (i.placeholder || '').includes(ph));
          if (el) {
            setter.call(el, val);
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
          }
        };
        fill('Blue Nile', 'Addis Bright Academy');
        for (const p of document.querySelectorAll('input[placeholder*="09XXXXXXXX"]')) {
          setter.call(p, '0911223344');
          p.dispatchEvent(new Event('input', { bubbles: true }));
          p.dispatchEvent(new Event('change', { bubbles: true }));
        }
        fill('Birtukan', 'Meron Tadesse');
        fill('director@', 'meron@addisbright.et');
      });
      await ctx.browser.clickSelector('button[type="submit"]');
      await ctx.browser.waitFor(() => /REG-777/.test(document.body.innerText), [], 6000);
    },
  },
  {
    id: 'T4-02',
    tier: 4,
    feature: 'F10,F11',
    name: 'E2E Journey 2: Parent Login -> Home -> Pay with Discount -> Sandbox Confirm -> Result & Receipt',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/login', 1280, 800);
      await ctx.browser.clickByText('button', 'Parent');
      await sleep(150);
      await ctx.browser.evaluate(() => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        const phone = document.querySelector('input[placeholder*="09"]');
        const pin = document.querySelector('input[type="password"], input[placeholder*="PIN" i]');
        if (phone) {
          setter.call(phone, '0911111111');
          phone.dispatchEvent(new Event('input', { bubbles: true }));
        }
        if (pin) {
          setter.call(pin, '1234');
          pin.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
      await ctx.browser.clickSelector('button[type="submit"]');
      await ctx.browser.waitFor(() => /\/parent\/home/.test(window.location.pathname), [], 6000);

      await ctx.browser.goto('/parent/pay');
      const discPay = await auditDiscountsReadability(ctx.browser, 20, 20);
      ctx.assert(discPay.foundCount > 0 && discPay.violations.length === 0, `Parent pay discount readability failed: ${JSON.stringify(discPay)}`);

      await ctx.browser.clickByText('button', '^Pay with Chapa');
      await sleep(350);
      const hasConfirm = await ctx.browser.evaluate(() =>
        Array.from(document.querySelectorAll('button')).some((b) => /confirm.*payment|simulate.*success/i.test(b.textContent || ''))
      );
      if (hasConfirm) {
        await ctx.browser.clickByText('button', 'confirm.*payment|simulate.*success');
      }
      await ctx.browser.waitFor(() => /\/parent\/payment\/result/.test(window.location.pathname), [], 8000);
      await ctx.browser.waitFor(() => /Payment Successful/i.test(document.body.innerText), [], 8000);
      const resultDisc = await auditDiscountsReadability(ctx.browser, 20, 20);
      ctx.assert(resultDisc.foundCount > 0 && resultDisc.violations.length === 0, `Result discount readability failed: ${JSON.stringify(resultDisc)}`);
    },
  },
  {
    id: 'T4-03',
    tier: 4,
    feature: 'F2,F3,F11',
    name: 'E2E Journey 3: Parent Mobile (390x844) Amharic Toggle -> Home -> Pay -> History',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/home', 390, 844, { language: 'am' });
      for (const route of ['/parent/home', '/parent/pay', '/parent/history', '/parent/profile']) {
        await ctx.browser.goto(route);
        const typo = await auditTypography(ctx.browser, 18);
        const contrast = await auditContrast(ctx.browser, 4.5);
        ctx.assert(typo.violationsCount === 0, `${route} (am, 390px) sub-18px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
        ctx.assert(contrast.violationsCount === 0, `${route} (am, 390px) contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
      }
    },
  },
  {
    id: 'T4-04',
    tier: 4,
    feature: 'F6,F10,F12',
    name: 'E2E Journey 4: School Admin Dashboard -> Students -> Daily collections -> Analytics',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/dashboard', 1280, 800);
      const barsDash = await auditNoHorizontalProgressBars(ctx.browser);
      ctx.assert(barsDash.violationsCount === 0, `/admin/dashboard progress bars: ${JSON.stringify(barsDash.violations)}`);

      await ctx.browser.goto('/admin/students');
      const hasStudent = await ctx.browser.evaluate(() => /Abebe Kebede/.test(document.body.innerText));
      ctx.assert(hasStudent, 'Student missing on /admin/students');

      await ctx.browser.goto('/admin/reports');
      await ctx.browser.waitFor(() => document.body.innerText.includes('ETB 2,855.00'));
      await ctx.browser.setInputValue('input[inputmode="decimal"]', '599.99');
      await ctx.browser.waitFor(() => document.body.innerText.includes('Short by ETB 0.01'));

      await ctx.browser.goto('/admin/analytics');
      const barsAnalytics = await auditNoHorizontalProgressBars(ctx.browser);
      ctx.assert(barsAnalytics.violationsCount === 0, `/admin/analytics progress bars: ${JSON.stringify(barsAnalytics.violations)}`);
    },
  },
  {
    id: 'T4-05',
    tier: 4,
    feature: 'F10,F12',
    name: 'E2E Journey 5: School Admin Payment Settings -> Recalculate Preview -> Subscription Pay & History',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/settings/payments', 1280, 800);
      const t1 = await auditTypography(ctx.browser, 16);
      const c1 = await auditContrast(ctx.browser, 4.5);
      ctx.assert(t1.violationsCount === 0 && c1.violationsCount === 0, '/admin/settings/payments failed typography/contrast');

      await ctx.browser.goto('/admin/subscription/pay');
      const t2 = await auditTypography(ctx.browser, 16);
      const c2 = await auditContrast(ctx.browser, 4.5);
      ctx.assert(t2.violationsCount === 0 && c2.violationsCount === 0, '/admin/subscription/pay failed typography/contrast');

      await ctx.browser.goto('/admin/subscription/history');
      const t3 = await auditTypography(ctx.browser, 16);
      ctx.assert(t3.violationsCount === 0, '/admin/subscription/history sub-16px');
    },
  },
  {
    id: 'T4-06',
    tier: 4,
    feature: 'F6,F8,F13',
    name: 'E2E Journey 6: Super Admin Dashboard -> Registrations -> Payment Reviews -> Subscriptions -> Analytics',
    run: async (ctx) => {
      await openAs(ctx, 'SUPER_ADMIN', '/superadmin/dashboard', 1280, 800);
      for (const route of ['/superadmin/dashboard', '/superadmin/registrations', '/superadmin/payment-reviews', '/superadmin/subscriptions', '/superadmin/analytics']) {
        await ctx.browser.goto(route);
        const typo = await auditTypography(ctx.browser, 16);
        const contrast = await auditContrast(ctx.browser, 4.5);
        const bars = await auditNoHorizontalProgressBars(ctx.browser);
        ctx.assert(typo.violationsCount === 0, `${route} sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
        ctx.assert(contrast.violationsCount === 0, `${route} contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
        ctx.assert(bars.violationsCount === 0, `${route} progress bars: ${JSON.stringify(bars.violations)}`);
      }
    },
  },
  {
    id: 'T4-07',
    tier: 4,
    feature: 'F4',
    name: 'E2E Journey 7: Cross-Portal Role Guards & Expired 401 Redirects',
    run: async (ctx) => {
      // Unauthenticated user visiting /admin/dashboard -> /login
      await openAs(ctx, 'ANON', '/admin/dashboard', 1280, 800);
      await ctx.browser.waitFor(() => /\/login/.test(window.location.pathname), [], 5000);

      // Parent visiting /admin/dashboard -> /unauthorized
      await openAs(ctx, 'PARENT', '/admin/dashboard', 1280, 800);
      await ctx.browser.waitFor(() => /\/unauthorized/.test(window.location.pathname), [], 5000);

      // Expired JWT (401 + refresh 401) -> clears storage and redirects to /login
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/dashboard', 1280, 800, { force401All: true });
      await ctx.browser.waitFor(() => /\/login/.test(window.location.pathname), [], 6000);
    },
  },
  {
    id: 'T4-08',
    tier: 4,
    feature: 'F2,F3,F6',
    name: 'E2E Journey 8: Full 32-Route Desktop (1280x800) & Mobile (390x844) DOM Typography, Contrast & Progress Bar Sweep',
    run: async (ctx) => {
      const failures = [];
      let currentRole = null;

      for (const vp of [
        { name: 'desktop', width: 1280, height: 800, minPx: 16 },
        { name: 'mobile', width: 390, height: 844, minPx: 18 },
      ]) {
        await ctx.browser.setViewport(vp.width, vp.height);
        for (const item of ALL_PORTAL_ROUTES) {
          if (currentRole !== item.role) {
            const mock = createMockApiRouter();
            ctx.browser.setApiHandler(mock.handler);
            await ctx.browser.setStorageBeforeLoad(getAuthStorage(item.role));
            currentRole = item.role;
          }
          ctx.browser.clearErrors();
          await ctx.browser.goto(item.route, { waitMs: 350 });

          const typo = await auditTypography(ctx.browser, vp.minPx);
          const contrast = await auditContrast(ctx.browser, 4.5);
          const bars = await auditNoHorizontalProgressBars(ctx.browser);

          if (typo.violationsCount > 0 || contrast.violationsCount > 0 || bars.violationsCount > 0 || ctx.browser.pageErrors.length > 0) {
            failures.push({
              viewport: vp.name,
              route: item.route,
              subFloorCount: typo.violationsCount,
              subFloorSample: typo.violations.slice(0, 2),
              contrastCount: contrast.violationsCount,
              contrastSample: contrast.violations.slice(0, 2),
              progressBarCount: bars.violationsCount,
              pageErrors: ctx.browser.pageErrors,
            });
          }
        }
      }

      ctx.assert(
        failures.length === 0,
        `${failures.length} route-viewport checks failed across 32 routes × 2 viewports:\n${JSON.stringify(failures.slice(0, 8), null, 2)}`
      );
    },
  },
  {
    id: 'T4-09',
    tier: 4,
    feature: 'F11,F12,F13',
    name: 'E2E Journey 9: Adversarial XSS/Special-Character Escaping Across Parent, Admin & Super Admin Views',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/home', 390, 844, { adversarialStrings: true });
      const alertTriggered1 = await ctx.browser.evaluate(() => {
        return Boolean(document.querySelector('img[src="x"]')) || document.body.innerText.includes('<img') === false;
      });
      // React escapes text nodes so `<img src=x onerror=alert(1)>` appears literally in innerText and NOT as an <img> element!
      const injectedImg1 = await ctx.browser.evaluate(() => document.querySelectorAll('img[src="x"]').length);
      ctx.assert(injectedImg1 === 0, 'XSS <img> tag injected in /parent/home');

      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/students', 1280, 800, { adversarialStrings: true });
      const injectedImg2 = await ctx.browser.evaluate(() => document.querySelectorAll('img[src="x"]').length);
      ctx.assert(injectedImg2 === 0, 'XSS <img> tag injected in /admin/students');

      await openAs(ctx, 'SUPER_ADMIN', '/superadmin/registrations', 1280, 800, { adversarialStrings: true });
      const injectedScript = await ctx.browser.evaluate(() =>
        Array.from(document.querySelectorAll('script')).some((s) => (s.textContent || '').includes('alert("xss")'))
      );
      ctx.assert(!injectedScript && alertTriggered1 !== undefined, 'XSS <script> tag injected in /superadmin/registrations');
    },
  },
  {
    id: 'T4-11',
    tier: 4,
    feature: 'F10',
    name: 'Director checks devices and opens a correction review without changing the payment',
    run: async (ctx) => {
      await openAs(ctx,'SCHOOL_ADMIN','/admin/security',1280,800);
      await ctx.browser.waitFor(()=>document.body.innerText.includes('CASE-099'),[],6000);
      const visible=await ctx.browser.evaluate(()=>document.body.innerText);
      for (const label of ['This device','Reviewer','Guardian verification','Payment corrections']) {
        ctx.assert(visible.includes(label),'Missing '+label);
      }
      await ctx.browser.clickByText('button','^APPROVE$');
      await ctx.browser.waitFor(()=>document.querySelector('[role=dialog] input[type=password]')!==null,[],3000);
      await ctx.browser.clickByText('button','^Cancel$');
    },
  },
  {
    id: 'T4-10',
    tier: 4,
    feature: 'F1',
    name: 'E2E Journey 10: Full Build, Type-Check, Lint & Vitest Gate in frontend/',
    run: async (ctx) => {
      if (ctx.skipBuildGate) return;
      const frontendDir = path.resolve(ctx.rootDir, 'frontend');
      for (const cmd of ['npm run type-check', 'npm run lint', 'npm test', 'npm run build']) {
        if (!ctx.buildGateCache[cmd]) {
          try {
            const out = execSync(cmd, { cwd: frontendDir, encoding: 'utf8', stdio: 'pipe', timeout: 120_000 });
            ctx.buildGateCache[cmd] = { ok: true, output: out };
          } catch (err) {
            ctx.buildGateCache[cmd] = {
              ok: false,
              output: `${err.stdout || ''}\n${err.stderr || ''}`.trim().slice(0, 1200),
            };
          }
        }
        ctx.assert(ctx.buildGateCache[cmd].ok, `${cmd} failed:\n${ctx.buildGateCache[cmd].output}`);
      }
    },
  },
];
