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

async function openCombo(ctx, { role, route, width, height, language = 'en', calendarType = 'ETHIOPIAN', earlyDiscountAmount = 150, siblingDiscountAmount = 200, emptyMode = false }) {
  const mock = createMockApiRouter({ language, calendarType, earlyDiscountAmount, siblingDiscountAmount, emptyMode });
  ctx.browser.setApiHandler(mock.handler);
  await ctx.browser.setViewport(width, height);
  await ctx.browser.setStorageBeforeLoad(getAuthStorage(role, { language }));
  ctx.browser.clearErrors();
  await ctx.browser.goto(route);
  return mock;
}

export const tier3Tests = [
  {
    id: 'T3-01',
    tier: 3,
    feature: 'F2,F3,F5',
    name: 'Pairwise: ANON × 1280x800 × en × / (checkout card + typography + contrast)',
    run: async (ctx) => {
      await openCombo(ctx, { role: 'ANON', route: '/', width: 1280, height: 800, language: 'en' });
      const card = await auditHeroCheckoutCard(ctx.browser);
      const typo = await auditTypography(ctx.browser, 16);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(card.found && card.prohibitedFound.length === 0, `Hero card issue: ${JSON.stringify(card)}`);
      ctx.assert(typo.violationsCount === 0, `Desktop sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `Desktop contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T3-02',
    tier: 3,
    feature: 'F2,F3,F5',
    name: 'Pairwise: ANON × 390x844 × am × / (mobile Amharic landing)',
    run: async (ctx) => {
      await openCombo(ctx, { role: 'ANON', route: '/', width: 390, height: 844, language: 'am' });
      const typo = await auditTypography(ctx.browser, 18);
      const contrast = await auditContrast(ctx.browser, 4.5);
      const bars = await auditNoHorizontalProgressBars(ctx.browser);
      ctx.assert(typo.violationsCount === 0, `Mobile Amharic / sub-18px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `Mobile Amharic / contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
      ctx.assert(bars.violationsCount === 0, `Progress bars found: ${JSON.stringify(bars.violations)}`);
    },
  },
  {
    id: 'T3-03',
    tier: 3,
    feature: 'F2,F3,F10,F11',
    name: 'Pairwise: PARENT × 390x844 × en × Discount=ON × /parent/pay',
    run: async (ctx) => {
      await openCombo(ctx, { role: 'PARENT', route: '/parent/pay', width: 390, height: 844, language: 'en', earlyDiscountAmount: 150 });
      const typo = await auditTypography(ctx.browser, 18);
      const disc = await auditDiscountsReadability(ctx.browser, 20, 20);
      ctx.assert(typo.violationsCount === 0, `Parent pay mobile sub-18px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(disc.foundCount > 0 && disc.violations.length === 0, `Discount prominence issue: ${JSON.stringify(disc)}`);
    },
  },
  {
    id: 'T3-04',
    tier: 3,
    feature: 'F2,F3,F10,F11',
    name: 'Pairwise: PARENT × 1280x800 × am × Discount=ON × /parent/pay',
    run: async (ctx) => {
      await openCombo(ctx, { role: 'PARENT', route: '/parent/pay', width: 1280, height: 800, language: 'am', earlyDiscountAmount: 150 });
      const typo = await auditTypography(ctx.browser, 16);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `Parent pay desktop Amharic sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `Parent pay desktop Amharic contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T3-05',
    tier: 3,
    feature: 'F2,F3,F6,F12',
    name: 'Pairwise: SCHOOL_ADMIN × 1280x800 × ETHIOPIAN × /admin/analytics',
    run: async (ctx) => {
      await openCombo(ctx, { role: 'SCHOOL_ADMIN', route: '/admin/analytics', width: 1280, height: 800, calendarType: 'ETHIOPIAN' });
      const bars = await auditNoHorizontalProgressBars(ctx.browser);
      const typo = await auditTypography(ctx.browser, 16);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(bars.violationsCount === 0, `Progress bars on /admin/analytics: ${JSON.stringify(bars.violations)}`);
      ctx.assert(typo.violationsCount === 0, `/admin/analytics sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `/admin/analytics contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T3-06',
    tier: 3,
    feature: 'F2,F3,F6,F13',
    name: 'Pairwise: SUPER_ADMIN × 1280x800 × /superadmin/analytics',
    run: async (ctx) => {
      await openCombo(ctx, { role: 'SUPER_ADMIN', route: '/superadmin/analytics', width: 1280, height: 800 });
      const bars = await auditNoHorizontalProgressBars(ctx.browser);
      const typo = await auditTypography(ctx.browser, 16);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(bars.violationsCount === 0, `Progress bars on /superadmin/analytics: ${JSON.stringify(bars.violations)}`);
      ctx.assert(typo.violationsCount === 0, `/superadmin/analytics sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `/superadmin/analytics contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T3-07',
    tier: 3,
    feature: 'F2,F3,F12',
    name: 'Pairwise: SCHOOL_ADMIN × 390x844 × GREGORIAN × /admin/payments',
    run: async (ctx) => {
      await openCombo(ctx, { role: 'SCHOOL_ADMIN', route: '/admin/payments', width: 390, height: 844, calendarType: 'GREGORIAN' });
      const typo = await auditTypography(ctx.browser, 18);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `/admin/payments mobile sub-18px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `/admin/payments mobile contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T3-08',
    tier: 3,
    feature: 'F2,F3,F13',
    name: 'Pairwise: SUPER_ADMIN × 390x844 × /superadmin/subscriptions',
    run: async (ctx) => {
      await openCombo(ctx, { role: 'SUPER_ADMIN', route: '/superadmin/subscriptions', width: 390, height: 844 });
      const typo = await auditTypography(ctx.browser, 18);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `/superadmin/subscriptions mobile sub-18px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `/superadmin/subscriptions mobile contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T3-09',
    tier: 3,
    feature: 'F4,F11',
    name: 'Pairwise: PARENT × Telebirr method × 390x844 × /parent/pay',
    run: async (ctx) => {
      await openCombo(ctx, { role: 'PARENT', route: '/parent/pay', width: 390, height: 844 });
      await ctx.browser.clickByText('button, label, div', 'Telebirr').catch(() => {});
      await sleep(200);
      const typo = await auditTypography(ctx.browser, 18);
      ctx.assert(typo.violationsCount === 0, `Telebirr selection mobile sub-18px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T3-10',
    tier: 3,
    feature: 'F4,F12',
    name: 'Pairwise: SCHOOL_ADMIN × emptyMode=true × 1280x800 × /admin/dashboard',
    run: async (ctx) => {
      await openCombo(ctx, { role: 'SCHOOL_ADMIN', route: '/admin/dashboard', width: 1280, height: 800, emptyMode: true });
      const typo = await auditTypography(ctx.browser, 16);
      const bars = await auditNoHorizontalProgressBars(ctx.browser);
      ctx.assert(typo.violationsCount === 0, `Empty admin dashboard sub-16px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(bars.violationsCount === 0, `Empty admin dashboard progress bars: ${JSON.stringify(bars.violations)}`);
    },
  },
  {
    id: 'T3-11',
    tier: 3,
    feature: 'F10,F12',
    name: 'Pairwise: SCHOOL_ADMIN × 390x844 × /admin/settings/payments',
    run: async (ctx) => {
      await openCombo(ctx, { role: 'SCHOOL_ADMIN', route: '/admin/settings/payments', width: 390, height: 844 });
      const typo = await auditTypography(ctx.browser, 18);
      const contrast = await auditContrast(ctx.browser, 4.5);
      ctx.assert(typo.violationsCount === 0, `/admin/settings/payments mobile sub-18px: ${JSON.stringify(typo.violations.slice(0, 4))}`);
      ctx.assert(contrast.violationsCount === 0, `/admin/settings/payments mobile contrast: ${JSON.stringify(contrast.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T3-12',
    tier: 3,
    feature: 'F4,F13',
    name: 'Pairwise: SUPER_ADMIN × 1280x800 × /superadmin/payment-reviews + /superadmin/registrations',
    run: async (ctx) => {
      await openCombo(ctx, { role: 'SUPER_ADMIN', route: '/superadmin/payment-reviews', width: 1280, height: 800 });
      const c1 = await auditContrast(ctx.browser, 4.5);
      ctx.assert(c1.violationsCount === 0, `/superadmin/payment-reviews contrast: ${JSON.stringify(c1.violations.slice(0, 4))}`);
      await ctx.browser.goto('/superadmin/registrations');
      const c2 = await auditContrast(ctx.browser, 4.5);
      ctx.assert(c2.violationsCount === 0, `/superadmin/registrations contrast: ${JSON.stringify(c2.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T3-13',
    tier: 3,
    feature: 'F7,F8',
    name: 'Pairwise: Cross-route / -> /plans -> /register separation invariants hold on desktop',
    run: async (ctx) => {
      await openCombo(ctx, { role: 'ANON', route: '/', width: 1280, height: 800 });
      const l = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(!l.hasPricingSection, '/ must not contain #pricing');
      await ctx.browser.goto('/plans');
      const p = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(p.priceMatches.length > 0 && p.hasPaymentBreakdown, '/plans must contain prices and payment breakdown');
      await ctx.browser.goto('/register');
      const r = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(r.priceMatches.length === 0, `/register must contain 0 prices: ${JSON.stringify(r.priceMatches)}`);
    },
  },
  {
    id: 'T3-14',
    tier: 3,
    feature: 'F7,F8',
    name: 'Pairwise: Cross-route /pricing -> /register separation invariants hold on mobile 390x844',
    run: async (ctx) => {
      await openCombo(ctx, { role: 'ANON', route: '/pricing', width: 390, height: 844 });
      const p = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(p.priceMatches.length > 0, '/pricing mobile missing plan prices');
      await ctx.browser.goto('/register');
      const r = await auditRegistrationAndPlansSeparation(ctx.browser);
      ctx.assert(r.priceMatches.length === 0, `/register mobile leaked prices: ${JSON.stringify(r.priceMatches)}`);
    },
  },
  {
    id: 'T3-15',
    tier: 3,
    feature: 'F9,F2',
    name: 'Pairwise: ROI card × 1280x800 × en × slider mid-range (1000 students, ETB 2000)',
    run: async (ctx) => {
      await openCombo(ctx, { role: 'ANON', route: '/', width: 1280, height: 800, language: 'en' });
      await ctx.browser.evaluate(() => {
        const inputs = Array.from(document.querySelectorAll('#roi-calculator input[type="range"]'));
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(inputs[0], '1000');
        inputs[0].dispatchEvent(new Event('input', { bubbles: true }));
        inputs[0].dispatchEvent(new Event('change', { bubbles: true }));
        setter.call(inputs[1], '2000');
        inputs[1].dispatchEvent(new Event('input', { bubbles: true }));
        inputs[1].dispatchEvent(new Event('change', { bubbles: true }));
      });
      await sleep(150);
      const roi = await auditRoiCalculatorCard(ctx.browser);
      ctx.assert(roi.found && roi.isOrangeVariation && roi.contrast.violationsCount === 0, `ROI mid-range failed: ${JSON.stringify(roi)}`);
    },
  },
  {
    id: 'T3-16',
    tier: 3,
    feature: 'F9,F2',
    name: 'Pairwise: ROI card × 390x844 × am × orange background & contrast',
    run: async (ctx) => {
      await openCombo(ctx, { role: 'ANON', route: '/', width: 390, height: 844, language: 'am' });
      const roi = await auditRoiCalculatorCard(ctx.browser);
      ctx.assert(roi.found && roi.isOrangeVariation && roi.contrast.violationsCount === 0, `ROI mobile Amharic failed: ${JSON.stringify(roi)}`);
    },
  },
  {
    id: 'T3-17',
    tier: 3,
    feature: 'F1,F4',
    name: 'Pairwise: AdminLayout × 1280x800 × SCHOOL_ADMIN subscription pay & history routes',
    run: async (ctx) => {
      await openCombo(ctx, { role: 'SCHOOL_ADMIN', route: '/admin/subscription/pay', width: 1280, height: 800 });
      const t1 = await auditTypography(ctx.browser, 16);
      ctx.assert(t1.violationsCount === 0, `/admin/subscription/pay sub-16px: ${JSON.stringify(t1.violations.slice(0, 4))}`);
      await ctx.browser.goto('/admin/subscription/history');
      const t2 = await auditTypography(ctx.browser, 16);
      ctx.assert(t2.violationsCount === 0, `/admin/subscription/history sub-16px: ${JSON.stringify(t2.violations.slice(0, 4))}`);
    },
  },
  {
    id: 'T3-18',
    tier: 3,
    feature: 'F11,F2,F3',
    name: 'Pairwise: PARENT × 1280x800 × /parent/history + /parent/profile desktop responsiveness',
    run: async (ctx) => {
      await openCombo(ctx, { role: 'PARENT', route: '/parent/history', width: 1280, height: 800 });
      const t1 = await auditTypography(ctx.browser, 16);
      const c1 = await auditContrast(ctx.browser, 4.5);
      ctx.assert(t1.violationsCount === 0 && c1.violationsCount === 0, `Desktop /parent/history failed typo/contrast`);
      await ctx.browser.goto('/parent/profile');
      const t2 = await auditTypography(ctx.browser, 16);
      const c2 = await auditContrast(ctx.browser, 4.5);
      ctx.assert(t2.violationsCount === 0 && c2.violationsCount === 0, `Desktop /parent/profile failed typo/contrast`);
    },
  },
];
