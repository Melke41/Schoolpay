// Strict 3-Color Payoneer-Aligned Brand Palette (WCAG AA >= 4.5:1 verified)
export const colors = {
  // 1. Primary Brand: Royal Violet
  primary: '#46319B',           // Royal Violet — primary actions, active states, verified badges (9.66:1 on white)
  primaryHover: '#382580',      // Deeper Royal Violet hover
  primaryDeep: '#2A1B66',       // Deep Royal Violet for chips on dark purple panels
  primarySoft: '#F3F2F9',       // Soft Lavender surface tint

  // 2. Secondary Accent: Energetic Orange
  secondary: '#C2410C',         // Energetic Orange CTA & highlights (5.18:1 with white text)
  secondaryHover: '#9A2B00',    // Deep Orange hover (7.72:1 with white text)
  secondaryText: '#9A3412',     // Accessible Orange text on white / #FFF0EB (6.58:1+)
  secondarySoft: '#FFF0EB',     // Soft Orange surface tint

  // 3. Neutral Ink & Surfaces
  ink: '#15151B',               // Deep Charcoal headings & body ink (18.18:1 on white)
  muted: '#4B4B53',             // Accessible muted secondary ink (8.64:1 on white, 7.98:1 on #F4F6F8)
  surface: '#F4F6F8',           // Page pearl surface
  border: '#E1E7EC',            // Structural dividers & input borders
  white: '#FFFFFF',             // Pure White card surface
} as const;

export const typography = {
  fontFamily: "'Avenir Next World', 'AvenirNextWorld-Regular', system-ui, sans-serif",
  fontMedium: "'AvenirNextWorld-Medium', 'Avenir Next World', system-ui, sans-serif",
  mobileMin: '18px',
  desktopMin: '16px',
  discountMin: '20px',
  heroH1Desktop: '52px',
  sectionH2Desktop: '44px',
} as const;
