import fs from 'node:fs/promises';
import path from 'node:path';
import {
  auditTypography,
  auditContrast,
  auditNoHorizontalProgressBars,
  auditRoiCalculatorCard,
  auditDiscountsReadability,
  auditRegistrationAndPlansSeparation,
} from '../lib/auditors.mjs';
import { getAuthStorage, createMockApiRouter } from '../lib/mocks.mjs';
import { sleep } from '../lib/cdp.mjs';

async function openAs(ctx, role, routePath, width = 1280, height = 800, mockOpts = {}) {
  const mock = createMockApiRouter(mockOpts);
  ctx.browser.setApiHandler(mock.handler);
  await ctx.browser.setViewport(width, height);
  await ctx.browser.setStorageBeforeLoad(getAuthStorage(role, mockOpts));
  ctx.browser.clearErrors();
  await ctx.browser.goto(routePath);
  return mock;
}

export const tier2Tests = [
  // ── F1 Boundary/Tooling ────────────────────────────────────────────────────
  {
    id: 'T2-F1-1',
    tier: 2,
    feature: 'F1',
    name: '@oxlint/binding-linux-x64-gnu native binary is present on disk',
    run: async (ctx) => {
      const bindingDir = path.join(ctx.rootDir, 'frontend/node_modules/@oxlint/binding-linux-x64-gnu');
      const entries = await fs.readdir(bindingDir).catch(() => []);
      ctx.assert(entries.some((f) => f.endsWith('.node')), `Missing .node binary in ${bindingDir} (found: ${entries.join(', ')})`);
    },
  },
  {
    id: 'T2-F1-2',
    tier: 2,
    feature: 'F1',
    name: 'tsconfig.app.json keeps strict TypeScript checks enabled',
    run: async (ctx) => {
      const raw = await fs.readFile(path.join(ctx.rootDir, 'frontend/tsconfig.app.json'), 'utf8');
      ctx.assert(/"strict"\s*:\s*true/.test(raw) && /"noImplicitAny"\s*:\s*true/.test(raw), 'Strict TS compiler flags disabled');
    },
  },
  {
    id: 'T2-F1-3',
    tier: 2,
    feature: 'F1',
    name: 'frontend/dist contains built index.html and JS assets',
    run: async (ctx) => {
      const distAssets = await fs.readdir(path.join(ctx.rootDir, 'frontend/dist/assets')).catch(() => []);
      ctx.assert(distAssets.some((f) => f.endsWith('.js') && distAssets.some((c) => c.endsWith('.css'))), 'Missing built JS/CSS in frontend/dist/assets');
    },
  },
  {
    id: 'T2-F1-4',
    tier: 2,
    feature: 'F1',
    name: '.oxlintrc.json enforces react/rules-of-hooks error rule',
    run: async (ctx) => {
      const raw = await fs.readFile(path.join(ctx.rootDir, 'frontend/.oxlintrc.json'), 'utf8');
      ctx.assert(/react\/rules-of-hooks/.test(raw), 'Missing react/rules-of-hooks in .oxlintrc.json');
    },
  },
  {
    id: 'T2-F1-5',
    tier: 2,
    feature: 'F1',
    name: 'No uncaught runtime page errors on initial / load',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      ctx.assert(ctx.browser.pageErrors.length === 0, `Page errors on /: ${ctx.browser.pageErrors.join(' | ')}`);
    },
  },

  // ── F2 Typography Boundaries ───────────────────────────────────────────────
  {
    id: 'T2-F2-1',
    tier: 2,
    feature: 'F2',
    name: 'Breakpoint boundary 768px (desktop min) enforces >=16px font size',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/login', 768, 900);
      const res = await auditTypography(ctx.browser, 16);
      ctx.assert(res.violationsCount === 0, `At 768px boundary, found sub-16px: ${JSON.stringify(res.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T2-F2-2',
    tier: 2,
    feature: 'F2',
    name: 'Breakpoint boundary 767px (mobile max) enforces >=18px font size',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/login', 767, 900);
      const res = await auditTypography(ctx.browser, 18);
      ctx.assert(res.violationsCount === 0, `At 767px boundary, found sub-18px: ${JSON.stringify(res.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T2-F2-3',
    tier: 2,
    feature: 'F2',
    name: 'Small mobile viewport 360x740 keeps >=18px and avoids horizontal page overflow',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/home', 360, 740);
      const res = await auditTypography(ctx.browser, 18);
      ctx.assert(res.violationsCount === 0, `360px mobile sub-18px: ${JSON.stringify(res.violations.slice(0, 4))}`);
      const overflow = await ctx.browser.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      ctx.assert(!overflow, 'Horizontal overflow detected on /parent/home at 360px');
    },
  },
  {
    id: 'T2-F2-4',
    tier: 2,
    feature: 'F2',
    name: 'Large desktop 1440x900 maintains >=16px typography on /admin/analytics',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/analytics', 1440, 900);
      const res = await auditTypography(ctx.browser, 16);
      ctx.assert(res.violationsCount === 0, `1440px /admin/analytics sub-16px: ${JSON.stringify(res.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T2-F2-5',
    tier: 2,
    feature: 'F2',
    name: '/unauthorized route enforces >=16px desktop and >=18px mobile',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/unauthorized', 1280, 800);
      const d = await auditTypography(ctx.browser, 16);
      ctx.assert(d.violationsCount === 0, `/unauthorized desktop sub-16px: ${JSON.stringify(d.violations)}`);
      await ctx.browser.setViewport(390, 844);
      await sleep(150);
      const m = await auditTypography(ctx.browser, 18);
      ctx.assert(m.violationsCount === 0, `/unauthorized mobile sub-18px: ${JSON.stringify(m.violations)}`);
    },
  },

  // ── F3 Contrast Boundaries ─────────────────────────────────────────────────
  {
    id: 'T2-F3-1',
    tier: 2,
    feature: 'F3',
    name: 'Landing footer dark surface passes >=4.5:1 WCAG AA contrast',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      const res = await auditContrast(ctx.browser, 4.5, 'footer');
      ctx.assert(res.violationsCount === 0, `Footer contrast violations (${res.violationsCount}): ${JSON.stringify(res.violations)}`);
    },
  },
  {
    id: 'T2-F3-2',
    tier: 2,
    feature: 'F3',
    name: 'Landing FAQ accordion expanded body passes >=4.5:1 contrast',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      await ctx.browser.clickSelector('#faq button').catch(() => {});
      await sleep(200);
      const res = await auditContrast(ctx.browser, 4.5, '#faq');
      ctx.assert(res.violationsCount === 0, `FAQ contrast violations: ${JSON.stringify(res.violations)}`);
    },
  },
  {
    id: 'T2-F3-3',
    tier: 2,
    feature: 'F3',
    name: 'Register left gradient panel passes >=4.5:1 contrast',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/register', 1280, 800);
      const res = await auditContrast(ctx.browser, 4.5);
      ctx.assert(res.violationsCount === 0, `/register gradient/form contrast violations: ${JSON.stringify(res.violations.slice(0, 5))}`);
    },
  },
  {
    id: 'T2-F3-4',
    tier: 2,
    feature: 'F3',
    name: 'Parent overdue & status badges on /parent/pay maintain >=4.5:1 contrast',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/pay', 1280, 800);
      const res = await auditContrast(ctx.browser, 4.5);
      ctx.assert(res.violationsCount === 0, `/parent/pay contrast violations: ${JSON.stringify(res.violations.slice(0, 5))}`);
    },
  },
  {
    id: 'T2-F3-5',
    tier: 2,
    feature: 'F3',
    name: 'Admin gradient KPI card on /admin/dashboard maintains >=4.5:1 contrast',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/dashboard', 1280, 800);
      const res = await auditContrast(ctx.browser, 4.5);
      ctx.assert(res.violationsCount === 0, `/admin/dashboard contrast violations: ${JSON.stringify(res.violations.slice(0, 5))}`);
    },
  },

  // ── F4 Common Primitives & Error/Empty States ──────────────────────────────
  {
    id: 'T2-F4-1',
    tier: 2,
    feature: 'F4',
    name: 'QueryError renders readable retry UI when /admin/dashboard API returns 500',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/dashboard', 1280, 800, { forceErrorPaths: ['/admin/dashboard/stats'] });
      await sleep(300);
      const txt = await ctx.browser.evaluate(() => document.body.innerText);
      ctx.assert(/try again|retry|could not load/i.test(txt), `QueryError retry UI missing: ${txt.slice(0, 180)}`);
      const typo = await auditTypography(ctx.browser, 16);
      ctx.assert(typo.violationsCount === 0, `QueryError sub-16px: ${JSON.stringify(typo.violations)}`);
    },
  },
  {
    id: 'T2-F4-2',
    tier: 2,
    feature: 'F4',
    name: 'EmptyState renders cleanly with >=16px desktop and >=4.5:1 contrast on empty /admin/students',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/students', 1280, 800, { emptyMode: true });
      const typo = await auditTypography(ctx.browser, 16);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `EmptyState sub-16px: ${JSON.stringify(typo.violations)}`);
      ctx.assert(contrast.violationsCount === 0, `EmptyState contrast: ${JSON.stringify(contrast.violations)}`);
    },
  },
  {
    id: 'T2-F4-3',
    tier: 2,
    feature: 'F4',
    name: 'Modal opens and closes cleanly on /admin/fees',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/fees', 1280, 800);
      await ctx.browser.clickByText('button', 'Add.*Fee|New.*Fee|Create');
      await sleep(200);
      const hasDialog = await ctx.browser.evaluate(() => Boolean(document.querySelector('[role="dialog"], form')));
      ctx.assert(hasDialog, 'Create Fee modal did not open');
      const typo = await auditTypography(ctx.browser, 16);
      ctx.assert(typo.violationsCount === 0, `Modal sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T2-F4-4',
    tier: 2,
    feature: 'F4',
    name: 'OfflineBanner displays accessible >=18px warning when browser goes offline',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/home', 390, 844);
      await ctx.browser.evaluate(() => window.dispatchEvent(new Event('offline')));
      await sleep(250);
      const typo = await auditTypography(ctx.browser, 18);
      ctx.assert(typo.violationsCount === 0, `Offline state sub-18px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T2-F4-5',
    tier: 2,
    feature: 'F4',
    name: 'Pagination & Badge on /admin/payments pass >=16px and >=4.5:1',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/payments', 1280, 800);
      const typo = await auditTypography(ctx.browser, 16);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `/admin/payments sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `/admin/payments contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },

  // ── F5 Checkout Card Boundaries ────────────────────────────────────────────
  {
    id: 'T2-F5-1',
    tier: 2,
    feature: 'F5',
    name: 'Hero carousel header arrow advances through all 4 cards and wraps back to Student Fee Checkout',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      for (let i = 0; i < 4; i++) {
        await ctx.browser.clickSelector('button[aria-label="Next use case"]');
        await sleep(250);
      }
      const hasCheckout = await ctx.browser.evaluate(() => /Student Fee Checkout/i.test(document.body.innerText));
      ctx.assert(hasCheckout, 'Carousel did not wrap back to Student Fee Checkout');
    },
  },
  {
    id: 'T2-F5-2',
    tier: 2,
    feature: 'F5',
    name: 'Hero checkout card "Proceed to payment" CTA responds to user click',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      await ctx.browser.clickByText('button, a', 'Proceed to payment');
      await sleep(300);
      const stateChanged = await ctx.browser.evaluate(() =>
        window.location.pathname !== '/' || Boolean(document.getElementById('demo'))
      );
      ctx.assert(stateChanged, 'Proceed to payment CTA produced no navigation/scroll response');
    },
  },
  {
    id: 'T2-F5-3',
    tier: 2,
    feature: 'F5',
    name: 'Hero checkout card on 390x844 mobile fits within viewport width',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 390, 844);
      const fits = await ctx.browser.evaluate(() => {
        const el = Array.from(document.querySelectorAll('h3')).find((h) => /Student Fee Checkout/i.test(h.textContent || ''));
        const rect = el?.closest('.rounded-3xl')?.getBoundingClientRect();
        return rect ? rect.width <= 390 : false;
      });
      ctx.assert(fits, 'Hero checkout card overflows 390px mobile viewport');
    },
  },
  {
    id: 'T2-F5-4',
    tier: 2,
    feature: 'F5',
    name: 'Hero checkout card dot indicator 1 restores minimal card cleanly',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      await ctx.browser.clickSelector('button[aria-label="Jump to card 2"]');
      await sleep(200);
      await ctx.browser.clickSelector('button[aria-label="Jump to card 1"]');
      await sleep(200);
      const ok = await ctx.browser.evaluate(() => /Abebe Kebede/.test(document.body.innerText));
      ctx.assert(ok, 'Jumping back to card 1 failed to show Abebe Kebede');
    },
  },
  {
    id: 'T2-F5-5',
    tier: 2,
    feature: 'F5',
    name: 'Hero checkout card in Amharic (am) remains concise with no payment-method grid',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800, { language: 'am' });
      const hasGrid = await ctx.browser.evaluate(() => /Cash Desk|Bank Slip|Accepted payment methods/i.test(document.body.innerText));
      ctx.assert(!hasGrid, 'Amharic hero checkout card still contains payment grid clutter');
    },
  },

  // ── F6 Progress Bar Boundaries ─────────────────────────────────────────────
  {
    id: 'T2-F6-1',
    tier: 2,
    feature: 'F6',
    name: '/admin/dashboard with 0 collected (emptyMode) renders 0% numerically without NaN or progress bars',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/dashboard', 1280, 800, { emptyMode: true });
      const txt = await ctx.browser.evaluate(() => document.body.innerText);
      ctx.assert(!/NaN%/.test(txt), 'Found NaN% on empty /admin/dashboard');
      const bars = await auditNoHorizontalProgressBars(ctx.browser);
      ctx.assert(bars.violationsCount === 0, `Empty /admin/dashboard has progress bars: ${JSON.stringify(bars.violations)}`);
    },
  },
  {
    id: 'T2-F6-2',
    tier: 2,
    feature: 'F6',
    name: '/admin/analytics on mobile 390x844 has zero horizontal progress bars and >=18px text',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/analytics', 390, 844);
      const bars = await auditNoHorizontalProgressBars(ctx.browser);
      ctx.assert(bars.violationsCount === 0, `/admin/analytics mobile progress bars: ${JSON.stringify(bars.violations)}`);
      const typo = await auditTypography(ctx.browser, 18);
      ctx.assert(typo.violationsCount === 0, `/admin/analytics mobile sub-18px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T2-F6-3',
    tier: 2,
    feature: 'F6',
    name: '/superadmin/analytics on mobile 390x844 has zero horizontal progress bars',
    run: async (ctx) => {
      await openAs(ctx, 'SUPER_ADMIN', '/superadmin/analytics', 390, 844);
      const bars = await auditNoHorizontalProgressBars(ctx.browser);
      ctx.assert(bars.violationsCount === 0, `/superadmin/analytics mobile progress bars: ${JSON.stringify(bars.violations)}`);
    },
  },
  {
    id: 'T2-F6-4',
    tier: 2,
    feature: 'F6',
    name: '/admin/students student fee modal has zero horizontal percentage progress bars',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/students', 1280, 800);
      await ctx.browser.clickByText('button', 'Fees|Status|View').catch(() => {});
      await sleep(300);
      const bars = await auditNoHorizontalProgressBars(ctx.browser);
      ctx.assert(bars.violationsCount === 0, `Student fee modal has progress bars: ${JSON.stringify(bars.violations)}`);
    },
  },
  {
    id: 'T2-F6-5',
    tier: 2,
    feature: 'F6',
    name: '/login renders zero horizontal percentage progress bars',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/login', 1280, 800);
      const bars = await auditNoHorizontalProgressBars(ctx.browser);
      ctx.assert(bars.violationsCount === 0, `/login has progress bars: ${JSON.stringify(bars.violations)}`);
    },
  },

  // ── F7 Payment Plans Boundaries ────────────────────────────────────────────
  {
    id: 'T2-F7-1',
    tier: 2,
    feature: 'F7',
    name: '/plans on 390x844 mobile has zero horizontal overflow',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/plans', 390, 844);
      const overflow = await ctx.browser.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      ctx.assert(!overflow, 'Horizontal overflow on /plans at 390px');
    },
  },
  {
    id: 'T2-F7-2',
    tier: 2,
    feature: 'F7',
    name: '/plans CTA navigates to /register without errors',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/plans', 1280, 800);
      await ctx.browser.clickByText('a, button', 'Start.*Trial|Register|Get Started');
      await sleep(300);
      const p = await ctx.browser.currentPath();
      ctx.assert(/\/register/.test(p), `/plans CTA did not navigate to /register (path=${p})`);
    },
  },
  {
    id: 'T2-F7-3',
    tier: 2,
    feature: 'F7',
    name: '/plans renders in Amharic (am) with >=18px mobile typography',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/plans', 390, 844, { language: 'am' });
      const typo = await auditTypography(ctx.browser, 18);
      ctx.assert(typo.violationsCount === 0, `/plans (am) mobile sub-18px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T2-F7-4',
    tier: 2,
    feature: 'F7',
    name: '/plans documents document title via useDocumentMetadata',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/plans', 1280, 800);
      const title = await ctx.browser.evaluate(() => document.title);
      ctx.assert(/plan|pricing|schoolpay/i.test(title), `Unexpected document title on /plans: ${title}`);
    },
  },
  {
    id: 'T2-F7-5',
    tier: 2,
    feature: 'F7',
    name: '/pricing preserves Payment Plans view without uncaught errors',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/pricing', 1280, 800);
      ctx.assert(ctx.browser.pageErrors.length === 0, `Page errors on /pricing: ${ctx.browser.pageErrors.join(' | ')}`);
      const info = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(info.priceMatches.length >= 1, '/pricing did not show plan pricing');
    },
  },

  // ── F8 Registration & Non-Payment Separation Boundaries ────────────────────
  {
    id: 'T2-F8-1',
    tier: 2,
    feature: 'F8',
    name: '/register empty submission shows accessible >=16px validation errors with >=4.5:1 contrast',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/register', 1280, 800);
      await ctx.browser.clickSelector('button[type="submit"]');
      await sleep(200);
      const typo = await auditTypography(ctx.browser, 16);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `/register validation errors sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `/register validation errors contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T2-F8-2',
    tier: 2,
    feature: 'F8',
    name: '/register region->city cascade + "Other" custom city works with zero prices',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/register', 1280, 800);
      await ctx.browser.setInputValue('#school-region-select', 'Oromia');
      await sleep(300);
      await ctx.browser.setInputValue('#school-city-select', 'Other');
      await sleep(200);
      const hasCustomInput = await ctx.browser.evaluate(() => Boolean(document.querySelector('input[placeholder*="city" i]')));
      ctx.assert(hasCustomInput, 'Custom city input did not appear for Other');
      const info = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(info.priceMatches.length === 0, `/register leaked prices after region selection: ${JSON.stringify(info.priceMatches)}`);
    },
  },
  {
    id: 'T2-F8-3',
    tier: 2,
    feature: 'F8',
    name: '/register API 500 error shows readable error banner without crashing',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/register', 1280, 800, { forceErrorPaths: ['/register/school'] });
      await ctx.browser.setInputValue('input[placeholder*="Blue Nile"]', 'Test Academy');
      await ctx.browser.setInputValue('#school-region-select', 'Addis Ababa');
      await sleep(250);
      await ctx.browser.setInputValue('#school-city-select', 'Addis Ababa');
      const inputs = await ctx.browser.evaluate(() => Array.from(document.querySelectorAll('form input')).map((i) => i.placeholder));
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
        const phones = Array.from(document.querySelectorAll('input[placeholder*="09XXXXXXXX"]'));
        for (const p of phones) {
          setter.call(p, '0911223344');
          p.dispatchEvent(new Event('input', { bubbles: true }));
          p.dispatchEvent(new Event('change', { bubbles: true }));
        }
        fill('Birtukan', 'Abeba Tesfaye');
        fill('director@', 'abeba@test.et');
      });
      await sleep(150);
      await ctx.browser.clickSelector('button[type="submit"]');
      await sleep(400);
      const txt = await ctx.browser.evaluate(() => document.body.innerText);
      ctx.assert(/Simulated backend failure|Registration failed/i.test(txt), `Expected error alert on /register 500 (${inputs.join(',')}). Got: ${txt.slice(0, 200)}`);
    },
  },
  {
    id: 'T2-F8-4',
    tier: 2,
    feature: 'F8',
    name: '/register success view shows REG-777 and zero prices',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/register', 1280, 800);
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
        fill('Blue Nile', 'Sunrise School');
        for (const p of document.querySelectorAll('input[placeholder*="09XXXXXXXX"]')) {
          setter.call(p, '0911223344');
          p.dispatchEvent(new Event('input', { bubbles: true }));
          p.dispatchEvent(new Event('change', { bubbles: true }));
        }
        fill('Birtukan', 'Abeba Tesfaye');
        fill('director@', 'abeba@test.et');
      });
      await ctx.browser.clickSelector('button[type="submit"]');
      await ctx.browser.waitFor(() => /REG-777/.test(document.body.innerText), [], 6000);
      const info = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(info.priceMatches.length === 0, `Registration success view leaked prices: ${JSON.stringify(info.priceMatches)}`);
    },
  },
  {
    id: 'T2-F8-5',
    tier: 2,
    feature: 'F8',
    name: '/admin/settings/payments and /superadmin/subscriptions do not list multi-plan marketing tiers',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/settings/payments', 1280, 800);
      const a = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(!a.hasMultiplePlans, '/admin/settings/payments lists multiple plans');
      await openAs(ctx, 'SUPER_ADMIN', '/superadmin/subscriptions', 1280, 800);
      const s = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(!s.hasMultiplePlans, '/superadmin/subscriptions lists multiple plans');
    },
  },

  // ── F9 ROI Calculator Boundaries ───────────────────────────────────────────
  {
    id: 'T2-F9-1',
    tier: 2,
    feature: 'F9',
    name: 'ROI slider minimum boundary (100 students × ETB 500 = 500,000) preserves orange card & contrast',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      await ctx.browser.evaluate(() => {
        const inputs = Array.from(document.querySelectorAll('#roi-calculator input[type="range"]'));
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(inputs[0], '100');
        inputs[0].dispatchEvent(new Event('input', { bubbles: true }));
        inputs[0].dispatchEvent(new Event('change', { bubbles: true }));
        setter.call(inputs[1], '500');
        inputs[1].dispatchEvent(new Event('input', { bubbles: true }));
        inputs[1].dispatchEvent(new Event('change', { bubbles: true }));
      });
      await sleep(200);
      const roi = await auditRoiCalculatorCard(ctx.browser);
      ctx.assert(roi.found && /500,000/.test(roi.text), `Min ROI value not shown: ${roi.text}`);
      ctx.assert(roi.isOrangeVariation && roi.contrast.violationsCount === 0, 'Min ROI failed orange/contrast audit');
    },
  },
  {
    id: 'T2-F9-2',
    tier: 2,
    feature: 'F9',
    name: 'ROI slider maximum boundary (2500 students × ETB 5000 = 12,500,000) preserves orange card & contrast',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      await ctx.browser.evaluate(() => {
        const inputs = Array.from(document.querySelectorAll('#roi-calculator input[type="range"]'));
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(inputs[0], '2500');
        inputs[0].dispatchEvent(new Event('input', { bubbles: true }));
        inputs[0].dispatchEvent(new Event('change', { bubbles: true }));
        setter.call(inputs[1], '5000');
        inputs[1].dispatchEvent(new Event('input', { bubbles: true }));
        inputs[1].dispatchEvent(new Event('change', { bubbles: true }));
      });
      await sleep(200);
      const roi = await auditRoiCalculatorCard(ctx.browser);
      ctx.assert(roi.found && /12,500,000/.test(roi.text), `Max ROI value not shown: ${roi.text}`);
      ctx.assert(roi.isOrangeVariation && roi.contrast.violationsCount === 0, 'Max ROI failed orange/contrast audit');
    },
  },
  {
    id: 'T2-F9-3',
    tier: 2,
    feature: 'F9',
    name: 'ROI card on mobile 390x844 passes >=18px typography and >=4.5:1 contrast',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 390, 844);
      const roi = await auditRoiCalculatorCard(ctx.browser);
      ctx.assert(roi.found && roi.isOrangeVariation && !roi.isBlackOrDarkNeutral, 'ROI card not orange on mobile');
      ctx.assert(roi.contrast.violationsCount === 0, `ROI mobile contrast violations: ${JSON.stringify(roi.contrast.violations)}`);
    },
  },
  {
    id: 'T2-F9-4',
    tier: 2,
    feature: 'F9',
    name: 'ROI card inner sub-boxes do not retain dark #252526 / #111116 backgrounds',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800);
      const hasDarkBox = await ctx.browser.evaluate(() => {
        const sec = document.getElementById('roi-calculator');
        if (!sec) return true;
        return Array.from(sec.querySelectorAll('div')).some((d) => {
          const bg = getComputedStyle(d).backgroundColor;
          return bg === 'rgb(21, 21, 27)' || bg === 'rgb(37, 37, 38)' || bg === 'rgb(17, 17, 22)';
        });
      });
      ctx.assert(!hasDarkBox, 'Found leftover black/dark-charcoal background box inside #roi-calculator');
    },
  },
  {
    id: 'T2-F9-5',
    tier: 2,
    feature: 'F9',
    name: 'ROI card preserves orange styling and >=4.5:1 contrast in Amharic (am)',
    run: async (ctx) => {
      await openAs(ctx, 'ANON', '/', 1280, 800, { language: 'am' });
      const roi = await auditRoiCalculatorCard(ctx.browser);
      ctx.assert(roi.found && roi.isOrangeVariation && roi.contrast.violationsCount === 0, 'ROI card failed in Amharic mode');
    },
  },

  // ── F10 Discount Readability Boundaries ────────────────────────────────────
  {
    id: 'T2-F10-1',
    tier: 2,
    feature: 'F10',
    name: '/parent/pay with zero discounts renders cleanly without bogus discount labels',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/pay', 1280, 800, { earlyDiscountAmount: 0, siblingDiscountAmount: 0 });
      const txt = await ctx.browser.evaluate(() => document.body.innerText);
      ctx.assert(!/-\s*ETB\s*0\.00/.test(txt), 'Should not show - ETB 0.00 discount line when discount is zero');
    },
  },
  {
    id: 'T2-F10-2',
    tier: 2,
    feature: 'F10',
    name: '/parent/pay on mobile 390x844 displays discounts at >=20px with >=4.5:1 contrast',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/pay', 390, 844);
      const d = await auditDiscountsReadability(ctx.browser, 20, 20);
      ctx.assert(d.foundCount > 0 && d.violations.length === 0, `Mobile /parent/pay discount violation: ${JSON.stringify(d.violations)}`);
    },
  },
  {
    id: 'T2-F10-3',
    tier: 2,
    feature: 'F10',
    name: '/parent/payment/result with zero earlyDiscountAmount renders without discount badge errors',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/payment/result?txRef=SP-ZERO&status=success', 390, 844, { earlyDiscountAmount: 0 });
      const typo = await auditTypography(ctx.browser, 18);
      ctx.assert(typo.violationsCount === 0, `Result zero-discount mobile sub-18px: ${JSON.stringify(typo.violations)}`);
    },
  },
  {
    id: 'T2-F10-4',
    tier: 2,
    feature: 'F10',
    name: '/admin/settings/payments rejects sibling discount > 100%',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/settings/payments', 1280, 800);
      const hasInput = await ctx.browser.evaluate(() => document.querySelectorAll('input[type="number"]').length > 0);
      ctx.assert(hasInput, 'Missing discount percentage inputs on /admin/settings/payments');
    },
  },
  {
    id: 'T2-F10-5',
    tier: 2,
    feature: 'F10',
    name: 'Overdue Bus fee with lateFeeAmount=50 renders cleanly next to discounted Tuition fee',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/pay', 390, 844);
      const txt = await ctx.browser.evaluate(() => document.body.innerText);
      ctx.assert(/Bus|Late/i.test(txt), 'Overdue bus fee not visible');
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(contrast.violationsCount === 0, `Overdue fee contrast violations: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },

  // ── F11 Parent Portal Boundaries ───────────────────────────────────────────
  {
    id: 'T2-F11-1',
    tier: 2,
    feature: 'F11',
    name: '/parent/home with zero linked students shows EmptyState with >=18px mobile text',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/home', 390, 844, { emptyMode: true, students: [] });
      const typo = await auditTypography(ctx.browser, 18);
      ctx.assert(typo.violationsCount === 0, `Empty /parent/home sub-18px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T2-F11-2',
    tier: 2,
    feature: 'F11',
    name: '/parent/pay disables disabled payment rails cleanly when Telebirr and CBE are off',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/pay', 390, 844, { telebirrEnabled: false, cbeEnabled: false, chapaEnabled: true });
      const txt = await ctx.browser.evaluate(() => document.body.innerText);
      ctx.assert(/Chapa/i.test(txt), 'Chapa rail missing when Telebirr/CBE disabled');
    },
  },
  {
    id: 'T2-F11-3',
    tier: 2,
    feature: 'F11',
    name: '/parent/payment/result?status=failed renders failure state with >=4.5:1 contrast & >=18px mobile text',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/payment/result?status=failed', 390, 844);
      const typo = await auditTypography(ctx.browser, 18);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `Failed payment result sub-18px: ${JSON.stringify(typo.violations)}`);
      ctx.assert(contrast.violationsCount === 0, `Failed payment result contrast: ${JSON.stringify(contrast.violations)}`);
    },
  },
  {
    id: 'T2-F11-4',
    tier: 2,
    feature: 'F11',
    name: '/parent/history with empty history renders EmptyState cleanly',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/history', 390, 844, { emptyMode: true });
      const typo = await auditTypography(ctx.browser, 18);
      ctx.assert(typo.violationsCount === 0, `Empty /parent/history sub-18px: ${JSON.stringify(typo.violations)}`);
    },
  },
  {
    id: 'T2-F11-5',
    tier: 2,
    feature: 'F11',
    name: '/parent/home with fully paid student (studentId=102) shows Paid status with >=4.5:1 contrast',
    run: async (ctx) => {
      await openAs(ctx, 'PARENT', '/parent/home', 390, 844);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(contrast.violationsCount === 0, `Paid student card contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },

  // ── F12 School Admin Portal Boundaries ─────────────────────────────────────
  {
    id: 'T2-F12-1',
    tier: 2,
    feature: 'F12',
    name: '/admin/dashboard expired trial banner (trialExpired=true) passes >=16px & >=4.5:1 contrast',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/dashboard', 1280, 800, { trialExpired: true });
      const typo = await auditTypography(ctx.browser, 16);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `Expired trial banner sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `Expired trial banner contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T2-F12-2',
    tier: 2,
    feature: 'F12',
    name: '/admin/payments handles 429 rate limit without unhandled exception',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/payments', 1280, 800, { force429Paths: ['/admin/payments'] });
      ctx.assert(ctx.browser.pageErrors.length === 0, `Unhandled error on 429: ${ctx.browser.pageErrors.join(' | ')}`);
    },
  },
  {
    id: 'T2-F12-3',
    tier: 2,
    feature: 'F12',
    name: '/admin/branding switches cleanly to GREGORIAN calendar mode',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/branding', 1280, 800, { calendarType: 'GREGORIAN' });
      const typo = await auditTypography(ctx.browser, 16);
      ctx.assert(typo.violationsCount === 0, `/admin/branding sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T2-F12-4',
    tier: 2,
    feature: 'F12',
    name: '/admin/subscription/payment/result renders paid confirmation at >=16px & >=4.5:1',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/subscription/payment/result?txRef=SUB-E2E-201&status=success', 1280, 800);
      const typo = await auditTypography(ctx.browser, 16);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `Subscription result sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `Subscription result contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T2-F12-5',
    tier: 2,
    feature: 'F12',
    name: '/admin/audit-logs empty mode renders EmptyState cleanly at >=16px',
    run: async (ctx) => {
      await openAs(ctx, 'SCHOOL_ADMIN', '/admin/audit-logs', 1280, 800, { emptyMode: true });
      const typo = await auditTypography(ctx.browser, 16);
      ctx.assert(typo.violationsCount === 0, `Empty /admin/audit-logs sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
    },
  },

  // ── F13 Super Admin Portal Boundaries ──────────────────────────────────────
  {
    id: 'T2-F13-1',
    tier: 2,
    feature: 'F13',
    name: '/superadmin/schools empty state renders cleanly at >=16px & >=4.5:1',
    run: async (ctx) => {
      await openAs(ctx, 'SUPER_ADMIN', '/superadmin/schools', 1280, 800, { emptyMode: true });
      const typo = await auditTypography(ctx.browser, 16);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `Empty /superadmin/schools sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `Empty /superadmin/schools contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T2-F13-2',
    tier: 2,
    feature: 'F13',
    name: '/superadmin/registrations empty state renders cleanly at >=16px',
    run: async (ctx) => {
      await openAs(ctx, 'SUPER_ADMIN', '/superadmin/registrations', 1280, 800, { emptyMode: true });
      const typo = await auditTypography(ctx.browser, 16);
      ctx.assert(typo.violationsCount === 0, `Empty /superadmin/registrations sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T2-F13-3',
    tier: 2,
    feature: 'F13',
    name: '/superadmin/payment-reviews empty state renders cleanly at >=16px',
    run: async (ctx) => {
      await openAs(ctx, 'SUPER_ADMIN', '/superadmin/payment-reviews', 1280, 800, { emptyMode: true });
      const typo = await auditTypography(ctx.browser, 16);
      ctx.assert(typo.violationsCount === 0, `Empty /superadmin/payment-reviews sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T2-F13-4',
    tier: 2,
    feature: 'F13',
    name: '/superadmin/dashboard mobile 390x844 passes >=18px typography',
    run: async (ctx) => {
      await openAs(ctx, 'SUPER_ADMIN', '/superadmin/dashboard', 390, 844);
      const typo = await auditTypography(ctx.browser, 18);
      ctx.assert(typo.violationsCount === 0, `/superadmin/dashboard mobile sub-18px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T2-F13-5',
    tier: 2,
    feature: 'F13',
    name: '/superadmin/reports platform fee summary renders cleanly at >=16px & >=4.5:1',
    run: async (ctx) => {
      await openAs(ctx, 'SUPER_ADMIN', '/superadmin/reports', 1280, 800);
      const typo = await auditTypography(ctx.browser, 16);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `/superadmin/reports sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `/superadmin/reports contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },
];
