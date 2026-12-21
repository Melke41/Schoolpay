export async function auditTypography(browser, minPx) {
  return browser.evaluate((threshold) => {
    const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'TITLE', 'META', 'LINK']);

    function isHiddenOrSrOnly(el) {
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const cs = getComputedStyle(cur);
        if (cs.display === 'none' || cs.visibility === 'hidden') return true;
        if (parseFloat(cs.opacity) === 0) return true;
        if (cur.getAttribute('aria-hidden') === 'true') return true;
        if (cs.clip === 'rect(0px, 0px, 0px, 0px)') return true;
        const r = cur.getBoundingClientRect();
        if (r.width <= 1 && r.height <= 1 && cs.overflow === 'hidden') return true;
        cur = cur.parentElement;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return true;
      return false;
    }

    function shortSelector(el) {
      const id = el.id ? `#${el.id}` : '';
      const cls = typeof el.className === 'string' && el.className.trim()
        ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.')
        : '';
      return `${el.tagName.toLowerCase()}${id}${cls}`;
    }

    const candidates = [];
    const all = document.body.querySelectorAll('*');
    for (const el of all) {
      if (SKIP_TAGS.has(el.tagName)) continue;

      let directText = '';
      for (const n of el.childNodes) {
        if (n.nodeType === 3) directText += n.textContent || '';
      }
      directText = directText.replace(/\s+/g, ' ').trim();

      const isInput = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
      const isSvgText = el.tagName === 'text' || el.tagName === 'tspan';

      let sampleText = directText;
      if (!sampleText && isInput) {
        sampleText = (el.value || el.getAttribute('placeholder') || '').trim();
      }
      if (!sampleText && isSvgText) {
        sampleText = (el.textContent || '').replace(/\s+/g, ' ').trim();
      }
      if (!sampleText) continue;
      if (isHiddenOrSrOnly(el)) continue;

      const fontSize = parseFloat(getComputedStyle(el).fontSize);
      candidates.push({
        el,
        fontSize,
        text: sampleText.slice(0, 60),
        selector: shortSelector(el),
      });
    }

    const violations = candidates
      .filter((c) => c.fontSize < threshold - 0.05)
      .map(({ fontSize, text, selector }) => ({
        fontSize: Math.round(fontSize * 100) / 100,
        minRequired: threshold,
        text,
        selector,
      }));

    return {
      totalChecked: candidates.length,
      violationsCount: violations.length,
      minFound: candidates.length ? Math.min(...candidates.map((c) => c.fontSize)) : null,
      violations: violations.slice(0, 25),
    };
  }, minPx);
}

export async function auditContrast(browser, minRatio = 4.5, scopeSelector = null) {
  return browser.evaluate((threshold, scopeSel) => {
    const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'TITLE', 'META', 'LINK']);

    function parseColor(str) {
      if (!str || str === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
      const rgba = str.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
      if (rgba) {
        return {
          r: Number(rgba[1]),
          g: Number(rgba[2]),
          b: Number(rgba[3]),
          a: rgba[4] !== undefined ? Number(rgba[4]) : 1,
        };
      }
      const hex = str.match(/^#([0-9a-f]{3,8})$/i);
      if (hex) {
        let h = hex[1];
        if (h.length === 3 || h.length === 4) {
          h = h.split('').map((c) => c + c).join('');
        }
        return {
          r: parseInt(h.slice(0, 2), 16),
          g: parseInt(h.slice(2, 4), 16),
          b: parseInt(h.slice(4, 6), 16),
          a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
        };
      }
      return null;
    }

    function extractGradientColors(bgImage) {
      if (!bgImage || bgImage === 'none' || !bgImage.includes('gradient')) return [];
      const matches = bgImage.match(/rgba?\([^)]+\)|#[0-9a-f]{3,8}/gi) || [];
      return matches.map(parseColor).filter((c) => c && c.a > 0.05);
    }

    function blend(fg, bg) {
      const a = fg.a + bg.a * (1 - fg.a);
      if (a === 0) return { r: 255, g: 255, b: 255, a: 1 };
      return {
        r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
        g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
        b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
        a,
      };
    }

    function relLuminance({ r, g, b }) {
      const toLin = (c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
    }

    function contrastRatio(c1, c2) {
      const l1 = relLuminance(c1);
      const l2 = relLuminance(c2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }

    function getEffectiveBackgrounds(el) {
      const chain = [];
      let cur = el;
      while (cur && cur.nodeType === 1) {
        chain.unshift(cur);
        cur = cur.parentElement;
      }

      let base = { r: 255, g: 255, b: 255, a: 1 };
      let gradientStops = null;

      for (const node of chain) {
        const cs = getComputedStyle(node);
        const bg = parseColor(cs.backgroundColor);
        const grad = extractGradientColors(cs.backgroundImage);

        if (grad.length > 0) {
          gradientStops = grad.map((stop) => blend(stop, base));
        } else if (bg && bg.a > 0.01) {
          base = blend(bg, base);
          if (bg.a >= 0.98) {
            gradientStops = null;
          } else if (gradientStops) {
            gradientStops = gradientStops.map((s) => blend(bg, s));
          }
        }
      }

      return gradientStops && gradientStops.length > 0 ? gradientStops : [base];
    }

    function isHiddenOrInactiveCarousel(el) {
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const cs = getComputedStyle(cur);
        if (cs.display === 'none' || cs.visibility === 'hidden') return true;
        if (parseFloat(cs.opacity) === 0) return true;
        if (cur.getAttribute('aria-hidden') === 'true') return true;
        if (cs.clip === 'rect(0px, 0px, 0px, 0px)') return true;
        // Skip dimmed inactive hero carousel slides (transform scale < 0.95 & opacity < 0.6)
        if (parseFloat(cs.opacity) < 0.6 && cs.transform && cs.transform !== 'none') return true;
        const r = cur.getBoundingClientRect();
        if (r.width <= 1 && r.height <= 1 && cs.overflow === 'hidden') return true;
        cur = cur.parentElement;
      }
      const rect = el.getBoundingClientRect();
      return rect.width === 0 || rect.height === 0;
    }

    function shortSelector(el) {
      const id = el.id ? `#${el.id}` : '';
      const cls = typeof el.className === 'string' && el.className.trim()
        ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.')
        : '';
      return `${el.tagName.toLowerCase()}${id}${cls}`;
    }

    const root = scopeSel ? document.querySelector(scopeSel) : document.body;
    if (!root) {
      return { totalChecked: 0, violationsCount: 1, minRatioFound: 0, violations: [{ reason: `Scope ${scopeSel} not found` }] };
    }

    const all = root.querySelectorAll('*');
    const results = [];
    for (const el of all) {
      if (SKIP_TAGS.has(el.tagName)) continue;
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue;

      let directText = '';
      for (const n of el.childNodes) {
        if (n.nodeType === 3) directText += n.textContent || '';
      }
      directText = directText.replace(/\s+/g, ' ').trim();
      const isSvgText = el.tagName === 'text' || el.tagName === 'tspan';
      const sampleText = directText || (isSvgText ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '');
      if (!sampleText) continue;
      if (isHiddenOrInactiveCarousel(el)) continue;

      const cs = getComputedStyle(el);
      const rawFg = parseColor(isSvgText ? cs.fill : cs.color);
      if (!rawFg) continue;
      const elOpacity = parseFloat(cs.opacity);
      const fgWithOpacity = { ...rawFg, a: rawFg.a * (isNaN(elOpacity) ? 1 : elOpacity) };

      const bgs = getEffectiveBackgrounds(el);
      let worstRatio = Infinity;
      let worstBg = bgs[0];
      for (const bg of bgs) {
        const effFg = blend(fgWithOpacity, bg);
        const r = contrastRatio(effFg, bg);
        if (r < worstRatio) {
          worstRatio = r;
          worstBg = bg;
        }
      }

      results.push({
        ratio: Math.round(worstRatio * 100) / 100,
        fg: `rgb(${Math.round(fgWithOpacity.r)},${Math.round(fgWithOpacity.g)},${Math.round(fgWithOpacity.b)},${fgWithOpacity.a.toFixed(2)})`,
        bg: `rgb(${Math.round(worstBg.r)},${Math.round(worstBg.g)},${Math.round(worstBg.b)})`,
        text: sampleText.slice(0, 50),
        selector: shortSelector(el),
      });
    }

    const violations = results.filter((r) => r.ratio < threshold - 0.02);
    return {
      totalChecked: results.length,
      violationsCount: violations.length,
      minRatioFound: results.length ? Math.min(...results.map((r) => r.ratio)) : null,
      violations: violations.slice(0, 25),
    };
  }, minRatio, scopeSelector);
}

export async function auditNoHorizontalProgressBars(browser) {
  return browser.evaluate(() => {
    const violations = [];

    function isVisible(el) {
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const cs = getComputedStyle(cur);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
        cur = cur.parentElement;
      }
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }

    function hasPercentContext(el) {
      let cur = el.parentElement;
      for (let i = 0; i < 4 && cur; i++) {
        const txt = (cur.textContent || '').trim();
        if (/\d+(?:\.\d+)?\s*%/.test(txt)) return true;
        cur = cur.parentElement;
      }
      return false;
    }

    // 1. Explicit progress elements with percentage context
    for (const el of document.querySelectorAll('progress, [role="progressbar"]')) {
      if (!isVisible(el)) continue;
      if (hasPercentContext(el)) {
        violations.push({
          type: 'aria-progressbar',
          selector: `${el.tagName.toLowerCase()}.${typeof el.className === 'string' ? el.className : ''}`,
          context: (el.parentElement?.parentElement?.textContent || '').trim().slice(0, 80),
        });
      }
    }

    // 2. Tailwind-style horizontal track + fill bar inside cards/tables/sections
    for (const track of document.querySelectorAll('div')) {
      if (track.closest('.recharts-wrapper')) continue;
      if (!isVisible(track)) continue;
      const cs = getComputedStyle(track);
      const rect = track.getBoundingClientRect();
      if (rect.height < 2 || rect.height > 20) continue;
      if (rect.width < 36 || rect.width / rect.height < 2.5) continue;
      if (track.children.length !== 1) continue;

      const fill = track.firstElementChild;
      if (!fill || fill.tagName !== 'DIV' || fill.children.length > 0) continue;
      const fcs = getComputedStyle(fill);
      const frect = fill.getBoundingClientRect();
      if (frect.height < rect.height * 0.5) continue;
      if (frect.width <= 0 || frect.width > rect.width + 1) continue;

      const styleW = fill.getAttribute('style') || '';
      const clsW = typeof fill.className === 'string' ? fill.className : '';
      const hasPercentWidth = /width\s*:\s*[\d.]+%/i.test(styleW) || /\bw-\[\d+(?:\.\d+)?%\]/.test(clsW);
      const isPartialFill = frect.width < rect.width * 0.995;
      const hasDistinctBg = fcs.backgroundColor !== cs.backgroundColor || (fcs.backgroundImage && fcs.backgroundImage !== 'none');

      if ((hasPercentWidth || (isPartialFill && hasDistinctBg)) && hasPercentContext(track)) {
        violations.push({
          type: 'track-fill-bar',
          trackWidth: Math.round(rect.width),
          fillWidth: Math.round(frect.width),
          height: Math.round(rect.height),
          className: clsW.slice(0, 60),
          context: (track.parentElement?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
        });
      }
    }

    return {
      violationsCount: violations.length,
      violations,
    };
  });
}

export async function checkClassExample(ctx) {
  const { browser, assert } = ctx;
  const before = await browser.evaluate(() => {
    const menu = document.querySelector('#menu-trigger')?.getBoundingClientRect();
    return {
      fits: document.documentElement.scrollWidth <= innerWidth &&
        (innerWidth >= 768 || (menu?.width >= 44 && menu.right <= innerWidth)),
      total: document.querySelector('#example')?.innerText,
      family: !!document.querySelector('main a[href="/login?tab=parent"]'),
      school: !!document.querySelector('main a[href="/register"]'),
    };
  });
  assert(before.fits && before.family && before.school, 'Menu or audience links missing');
  assert(before.total?.includes('ETB 2,000') && before.total.includes('ETB 2,200'), 'Incorrect initial totals');
  await browser.clickSelector('#example button');
  const after = await browser.evaluate(() => document.querySelector('#example').innerText);
  assert(after.includes('ETB 2,800') && after.includes('ETB 1,400'), 'Incorrect partial payment');
  await browser.clickSelector('#example button');
  assert(await browser.evaluate(() => document.querySelector('#example').innerText) === before.total,
    'Reset did not restore the original figures');
}

export async function checkSubscriptionEstimate(ctx, enrollment) {
  await ctx.browser.setInputValue('#enrollment', enrollment);
  const value = await ctx.browser.evaluate(() => document.querySelector('output').innerText);
  ctx.assert(value.includes('ETB ' + ((1500 + 5 * Math.max(0, enrollment - 250)) / enrollment).toFixed(2)), 'Incorrect cost per pupil: ' + value);
  const contrast = await auditContrast(ctx.browser, 4.5);
  ctx.assert(!contrast.violationsCount, JSON.stringify(contrast.violations.slice(0, 3)));
}

export async function auditDiscountsReadability(browser, minDesktopPx = 20, minMobilePx = 20) {
  return browser.evaluate((dPx, mPx) => {
    const isMobile = window.innerWidth < 768;
    const minPx = isMobile ? mPx : dPx;
    const items = [];
    const discountPattern = /(-\s*ETB\s*[\d,.]+|Saved\s*ETB\s*[\d,.]+|Early[\s-]*Payment\s*Discount|Sibling\s*Discount|Scholarship|\d+%\s*(?:off|discount))/i;

    for (const el of document.body.querySelectorAll('*')) {
      if (['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue;
      let directText = '';
      for (const n of el.childNodes) {
        if (n.nodeType === 3) directText += n.textContent || '';
      }
      directText = directText.replace(/\s+/g, ' ').trim();
      if (!directText || !discountPattern.test(directText)) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;

      const fontSize = parseFloat(cs.fontSize);
      items.push({
        text: directText.slice(0, 80),
        fontSize: Math.round(fontSize * 100) / 100,
        minRequired: minPx,
        passesProminence: fontSize >= minPx - 0.05,
        tag: el.tagName.toLowerCase(),
      });
    }

    return {
      foundCount: items.length,
      violations: items.filter((i) => !i.passesProminence),
      items,
    };
  }, minDesktopPx, minMobilePx);
}

export async function auditRegistrationAndPlansSeparation(browser) {
  return browser.evaluate(() => {
    const path = window.location.pathname;
    const bodyText = (document.body.innerText || '').replace(/\s+/g, ' ').trim();
    const priceMatches = bodyText.match(/(?:ETB|USD|\$)\s*\d[\d,]*(?:\.\d{2})?(?:\s*\/\s*(?:mo|month|year))?|\d[\d,]+\s*\/\s*(?:mo|month|year)/gi) || [];
    const hasPricingSection = Boolean(document.getElementById('pricing'));
    const hasMultiplePlans = (bodyText.match(/\bETB\s*[\d,]+\s*\/\s*(?:month|mo|year)\b/gi) || []).length > 1;
    const hasPaymentBreakdown =
      /subscription/i.test(bodyText) && /processing fee/i.test(bodyText) &&
      /total before/i.test(bodyText) && /30 days/i.test(bodyText) && !/90 days/i.test(bodyText);

    const linksToPlans = Array.from(document.querySelectorAll('a[href]')).some((a) =>
      /\/(plans|pricing)\b/i.test(a.getAttribute('href') || '')
    );

    return {
      path,
      textLength: bodyText.length,
      priceMatches,
      hasPricingSection,
      hasMultiplePlans,
      hasPaymentBreakdown,
      linksToPlans,
      bodySample: bodyText.slice(0, 200),
    };
  });
}
