# Payoneer-to-SchoolPay Design System Specification

## 1. Executive Summary & Architecture Foundation

This technical specification documents the design tokens, CSS architecture, component geometry, and layout blueprints extracted from the production Payoneer web frontend (`https://www.payoneer.com`, `https://myaccount.payoneer.com`) via reverse-engineering analysis (REA).

The objective is to adapt these global FinTech design patterns into **SchoolPay**, Ethiopia's premier SaaS school payment and fee management platform (React 18, Vite, TypeScript strict, Tailwind CSS). SchoolPay modernizes tuition collection across Ethiopian private academies using Telebirr, CBE Birr, and cash reconciliation under both Ethiopian and Gregorian academic calendars.

### Core Architecture Principles
1. **Fluid Typography & Spacing:** Dynamic viewport scaling using CSS `clamp()` and CSS custom properties rather than rigid fixed breakpoints.
2. **Layered Elevation & Depth:** Multi-layer soft shadows paired with translucent glassmorphic surfaces (`backdrop-filter: blur(16px)`).
3. **Pill & Bento Geometry:** High border-radii (`border-radius: 100px` on CTAs, `16px`–`24px` on cards and bento grids) that soften enterprise software into an approachable consumer-grade experience.
4. **Kinetic Micro-Interactions:** Subtle hover lifts (`translateY(-2px)`), directional arrow slides (`translateX(4px)`), and smoothly expanding active underlines (`transform: scaleX(1)`).
5. **Brand Transformation:** Converting Payoneer's international orange/purple palette into an authoritative, culturally resonant **Ethiopian FinTech Palette**:
   - **Imperial Navy & Deep Slate** (`#0B132B`, `#1E293B`) representing institutional trust, security, and banking authority.
   - **Vibrant Ethiopian Emerald** (`#00A75B`, `#10B981`) representing digital payment success (Telebirr & CBE Birr).
   - **Radiant Amber / Gold** (`#F59E0B`, `#D97706`) representing Ethiopian heritage, warmth, and educational prosperity.
   - **Electric FinTech Blue** (`#0075E1`, `#2563EB`) representing modern digital transaction rails.

---

## 2. Typography Scale & Hierarchy

### 2.1 Font Stacks
Payoneer utilizes custom geometric sans-serif typefaces (`AvenirNextWorld`, `din-condensed`, and `Payoneer-Level-One`). For SchoolPay, we map these to accessible, high-performance web and system fonts optimized for Latin and Ethiopic (Ge'ez) scripts:

- **Primary Brand & UI Font:**
  `"Plus Jakarta Sans", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans Ethiopic", sans-serif`
  *Weights:* Regular (400), Medium (500), SemiBold (600), Bold (700).
- **FinTech Condensed / Numeric Display:**
  `"DIN Alternate", "Roboto Condensed", "Barlow Semi Condensed", "Chakra Petch", sans-serif`
  *Usage:* Financial KPIs, currency figures (`ETB 14,500.00`), receipt reference codes (`SP-2026-004128`), and table amounts.
- **Display Heading Font:**
  `"Plus Jakarta Sans", "Cabinet Grotesk", sans-serif`
  *Usage:* Landing page hero titles, high-impact marketing headers.

### 2.2 Fluid Typography Tokens
Extracted from Payoneer's CSS custom properties and adapted for SchoolPay:

| Token Name | CSS Value / Formula | Desktop Equivalent | Mobile Equivalent | Line Height | Tracking | Purpose |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `--font-display-2xl` | `clamp(4.25rem, 8vw, 6.5rem)` | `104px` (6.5rem) | `68px` (4.25rem) | `100%` (`1.0`) | `-0.03em` | Massive hero numbers |
| `--font-display-xl` | `clamp(3.5rem, 6.5vw, 5.0rem)` | `80px` (5.0rem) | `56px` (3.5rem) | `105%` (`1.05`) | `-0.025em` | Landing page main headline |
| `--font-display-lg` | `clamp(2.75rem, 5.0vw, 3.75rem)` | `60px` (3.75rem) | `44px` (2.75rem) | `110%` (`1.1`) | `-0.02em` | Section hero headings |
| `--font-h1` | `clamp(2.25rem, 4.0vw, 3.0rem)` | `48px` (3.0rem) | `36px` (2.25rem) | `115%` (`1.15`) | `-0.015em` | Primary page title (`h1`) |
| `--font-h2` | `clamp(1.75rem, 3.0vw, 2.25rem)` | `36px` (2.25rem) | `28px` (1.75rem) | `120%` (`1.2`) | `-0.01em` | Section headers (`h2`) |
| `--font-h3` | `clamp(1.375rem, 2.0vw, 1.75rem)` | `28px` (1.75rem) | `22px` (1.375rem) | `125%` (`1.25`) | `-0.005em` | Card titles, modal headers (`h3`) |
| `--font-h4` | `clamp(1.125rem, 1.5vw, 1.375rem)` | `22px` (1.375rem) | `18px` (1.125rem) | `130%` (`1.3`) | `0` | Sub-card headers, widget titles (`h4`) |
| `--font-h5` | `1.125rem` (`18px`) | `18px` | `16px` | `140%` (`1.4`) | `0` | Table column groups, form section (`h5`) |
| `--font-h6` | `0.9375rem` (`15px`) | `15px` | `14px` | `140%` (`1.4`) | `+0.01em` | Compact headers, sidebar category (`h6`) |
| `--font-body-xl` | `clamp(1.125rem, 1.5vw, 1.375rem)`| `22px` | `18px` | `150%` (`1.5`) | `0` | Hero lead paragraph |
| `--font-body-lg` | `clamp(1.0rem, 1.25vw, 1.125rem)` | `18px` | `16px` | `150%` (`1.5`) | `0` | Standard lead copy, card body |
| `--font-body-md` | `0.9375rem` (`15px`) | `15px` | `15px` | `150%` (`1.5`) | `0` | Standard UI body, form fields, table data |
| `--font-body-sm` | `0.8125rem` (`13px`) | `13px` | `13px` | `140%` (`1.4`) | `+0.005em` | Helper text, metadata, badges |
| `--font-caption` | `0.75rem` (`12px`) | `12px` | `12px` | `130%` (`1.3`) | `+0.02em` | Footnotes, legal text, micro-labels |

---

## 3. Color System & Gradients

### 3.1 Payoneer Source Tokens vs SchoolPay Ethiopian FinTech Palette

Payoneer pairs dark charcoal `#15151b` / `#252526` with bright orange `#ff4800` and violet `#da54d8`. 
For SchoolPay, we keep the clean high-contrast architecture and surface hierarchy, but transpose the accent palette into an **Ethiopian FinTech Palette**:

```
Payoneer Reference                  SchoolPay Ethiopian FinTech
───────────────────────────────────────────────────────────────────────
Background: #f3f2f9 (lavender-tint) ──> #F8FAFC (clean pearl slate)
Dark Shell: #15151B (deep charcoal) ──> #0B132B (imperial navy obsidian)
Primary Action: #0075e1 / #46319b   ──> #0075E1 / #1D4ED8 (electric blue)
Vibrant Accent: #ff4800 (orange)    ──> #10B981 / #00A75B (emerald green)
Warm Secondary: #ffb547 (gold)      ──> #F59E0B / #D97706 (radiant amber)
Surface Card: #ffffff               ──> #FFFFFF (pure crisp white)
Border Sub: #dcdcdc / #edf0f5       ──> #E2E8F0 / #CBD5E1 (slate border)
```

### 3.2 Complete Color Token Matrix

#### Surface & Background Tokens
- `--sp-surface-canvas`: `#F8FAFC` (app canvas, landing section alternate)
- `--sp-surface-card`: `#FFFFFF` (elevated white cards, inputs)
- `--sp-surface-card-subtle`: `#F1F5F9` (muted inner card, table header)
- `--sp-surface-dark-canvas`: `#0B132B` (dark hero, auth right pane, footer)
- `--sp-surface-dark-card`: `#1C2541` (dark card elevation)
- `--sp-surface-dark-elevated`: `#243356` (dark hover state)
- `--sp-surface-glass-light`: `rgba(255, 255, 255, 0.85)` (sticky header backdrop)
- `--sp-surface-glass-dark`: `rgba(11, 19, 43, 0.85)` (dark sticky header backdrop)

#### Text Tokens
- `--sp-text-primary`: `#0F172A` (deep slate 900 — maximum contrast on light)
- `--sp-text-secondary`: `#475569` (slate 600 — body descriptions, captions)
- `--sp-text-muted`: `#94A3B8` (slate 400 — placeholders, inactive states)
- `--sp-text-inverse`: `#FFFFFF` (white text on dark navy or brand solids)
- `--sp-text-inverse-muted`: `#94A3B8` (slate 400 on dark surfaces)
- `--sp-text-brand`: `#0075E1` (primary interactive links)
- `--sp-text-emerald`: `#059669` (positive payment confirmation)
- `--sp-text-amber`: `#D97706` (pending / trial notices)

#### Border & Divider Tokens
- `--sp-border-subtle`: `#E2E8F0` (light border standard)
- `--sp-border-strong`: `#CBD5E1` (form field default border)
- `--sp-border-interactive`: `#0075E1` (focused input ring / active tab)
- `--sp-border-dark`: `rgba(255, 255, 255, 0.12)` (divider lines in dark theme)

#### Payment Rail Brand Tokens
- **Telebirr Accent:**
  - Solid: `#0072BC`
  - Light Background: `#EBF5FB`
  - Border: `#B9DDF2`
- **CBE Birr Accent:**
  - Solid: `#6C2D82` (CBE royal purple) / `#94389E`
  - Light Background: `#F7EEFA`
  - Border: `#DFC1E8`
- **Cash Settlement Accent:**
  - Solid: `#059669`
  - Light Background: `#ECFDF5`
  - Border: `#A7F3D0`

### 3.3 Signature Gradient Formulas

Payoneer uses a vibrant 3-stop signature gradient `linear-gradient(140.08deg, #ff4800 3.11%, #da54d8 50%, #0092f4 96.89%)`.
SchoolPay defines four tailored Ethiopian FinTech gradients:

1. **SchoolPay Hero Aurora Gradient:**
   ```css
   background: linear-gradient(135deg, #0B132B 0%, #1C2541 45%, #064E3B 100%);
   ```
   *Usage:* Marketing Hero background, Auth showcase right-pane.

2. **FinTech Multi-Stop Action Gradient (Re-themed from Payoneer):**
   ```css
   background: linear-gradient(135deg, #0075E1 0%, #10B981 50%, #F59E0B 100%);
   ```
   *Usage:* Accent badge rings, hero glow blobs, active gradient borders, landing feature badges.

3. **Button Hover Glow Gradient:**
   ```css
   background: linear-gradient(95deg, #0075E1 -20%, #10B981 130%);
   ```
   *Usage:* Primary CTA hover state, payment submit button.

4. **Soft Surface Accent Wash (Card Tint):**
   ```css
   background: linear-gradient(180deg, #F0FDF4 0%, #FFFFFF 100%);
   ```
   *Usage:* Success fee cards, Telebirr/CBE reconciliation summary containers.

---

## 4. Component Geometry (Exact CSS Specifications)

### 4.1 Buttons & Interactive CTAs

Payoneer employs full pill-shaped buttons (`border-radius: 100px` / `500px`) with distinct tactile feedback.

#### A. Button Sizes & Geometries
- **Small (Table actions, row buttons):**
  - `height`: `36px` (`min-height: 36px`)
  - `padding`: `0 16px`
  - `border-radius`: `9999px` (pill)
  - `font-size`: `13px`
  - `font-weight`: `600`
  - `line-height`: `18px`
- **Medium (Header CTA, modal actions, standard form buttons):**
  - `height`: `44px` (`min-height: 44px`)
  - `padding`: `0 24px`
  - `border-radius`: `9999px` (pill)
  - `font-size`: `15px`
  - `font-weight`: `600`
  - `line-height`: `20px`
- **Large (Hero CTA, primary landing action):**
  - `height`: `52px` (`min-height: 52px`)
  - `padding`: `0 32px`
  - `border-radius`: `9999px` (pill)
  - `font-size`: `16px`
  - `font-weight`: `600`
  - `line-height`: `24px`

#### B. Button Variants
- **Primary Pill (Brand Action):**
  ```css
  background-color: #0075E1;
  color: #FFFFFF;
  border: 1px solid transparent;
  box-shadow: 0 4px 14px rgba(0, 117, 225, 0.25);
  transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
  ```
  *Hover State:*
  ```css
  background-color: #0060BA;
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(0, 117, 225, 0.35);
  ```
  *Active State:*
  ```css
  transform: translateY(0);
  box-shadow: 0 2px 8px rgba(0, 117, 225, 0.3);
  ```

- **Secondary Pill (Ghost / Outline with Border):**
  ```css
  background-color: transparent;
  color: #0F172A;
  border: 1.5px solid #CBD5E1;
  transition: all 0.2s ease-in-out;
  ```
  *Hover State:*
  ```css
  background-color: #F8FAFC;
  border-color: #0075E1;
  color: #0075E1;
  transform: translateY(-1px);
  ```

- **Icon Arrow Interaction (Extracted from Payoneer):**
  When a button has `.is-style-icon-arrow`, the trailing SVG/icon has:
  ```css
  transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1);
  ```
  On button hover:
  ```css
  transform: translateX(4px);
  ```

---

### 4.2 Cards, Bento Grids & Floating Mockup Geometry

#### A. Standard Card
- `border-radius`: `16px` (mobile: `14px`)
- `background`: `#FFFFFF`
- `border`: `1px solid #E2E8F0`
- `padding`: `24px` (mobile: `16px`, large section: `32px`)
- `box-shadow`: `0 1px 3px rgba(0, 0, 0, 0.05), 0 10px 24px -8px rgba(15, 23, 42, 0.04)`
- `transition`: `transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.3s cubic-bezier(0.16, 1, 0.3, 1)`

*Card Hover State (Interactive cards):*
- `transform`: `translateY(-4px)`
- `box-shadow`: `0 20px 32px -8px rgba(15, 23, 42, 0.08), 0 1px 3px rgba(0, 0, 0, 0.04)`
- `border-color`: `#CBD5E1`

#### B. Floating Mockup UI Cards (Extracted from `.bl-floating-elements`)
In Payoneer's hero section, dynamic floating FinTech cards showcase transactions and payment rails. For SchoolPay, we deploy these to highlight:
1. Abebe Kebede — Grade 5 Tuition: `ETB 450.00` (Paid with Telebirr)
2. Sara Tadesse — Bus Fee: `ETB 150.00` (Confirmed via CBE Birr)
3. School Collection KPI: `99.2% On-Time Collection`

*Exact CSS Geometry:*
- `width`: `200px` (desktop), `172px` (mobile)
- `padding`: `18px 20px`
- `border-radius`: `16px`
- `background`: `#FFFFFF`
- `box-shadow`: `0 12px 28px rgba(15, 23, 42, 0.12), 0 2px 6px rgba(15, 23, 42, 0.04)`
- `border`: `1px solid rgba(255, 255, 255, 0.8)`
- `backdrop-filter`: `blur(8px)`
- `icon-box`: `width: 44px; height: 44px; border-radius: 12px; display: grid; place-items: center;`

#### C. Bento Grid Specification
- Layout: 12-column CSS Grid with variable spans:
  - Row 1: Span 8 (Hero Feature: Real-Time Payment Hub) + Span 4 (Quick Telebirr/CBE Birr QR Pay)
  - Row 2: Span 4 (Automated SMS Alerts) + Span 4 (Ethiopian Academic Calendar Sync) + Span 4 (Instant Official PDF Receipts)
- `gap`: `24px` (mobile: `16px`, wide desktop: `32px`)
- Card internal layout: `display: flex; flex-direction: column; justify-content: space-between; min-height: 280px;`

---

### 4.3 Form Inputs & Floating-Label Kinematics

Payoneer uses two distinct input patterns:
1. **Floating Underline Inputs** (Used in consumer auth and verification flows).
2. **Crisp Boxed Inputs** (Used in multi-field administrative forms).

SchoolPay supports both patterns:

#### A. Floating Underline Input (Payoneer Kinetic Specification)
- Container: `.sp-field-float { position: relative; width: 100%; margin-top: 24px; }`
- Base Input:
  ```css
  width: 100%;
  height: 28px;
  margin-top: 28px;
  margin-bottom: 4px;
  padding: 0;
  border: none;
  outline: none;
  background: transparent;
  font-size: 16px;
  color: #0F172A;
  z-index: 1;
  ```
- Floating Label:
  ```css
  position: absolute;
  top: 28px;
  left: 0;
  font-size: 16px;
  font-weight: 400;
  color: #64748B;
  pointer-events: none;
  transform-origin: left top;
  transition: all 250ms cubic-bezier(0.23, 1, 0.32, 1);
  ```
- Float Activation (when focused or filled):
  ```css
  transform: scale(0.82) translateY(-24px);
  color: #0075E1;
  font-weight: 500;
  ```
- Animated Underline Indicator:
  ```css
  /* Static base rule */
  .sp-field-float::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 0;
    width: 100%;
    height: 1px;
    background-color: #CBD5E1;
  }
  /* Expanding active rule */
  .sp-field-float::before {
    content: '';
    position: absolute;
    bottom: 0;
    left: 0;
    width: 100%;
    height: 2px;
    background-color: #0075E1;
    transform: scaleX(0);
    transition: transform 250ms cubic-bezier(0.23, 1, 0.32, 1);
    z-index: 2;
  }
  .sp-field-float:focus-within::before {
    transform: scaleX(1);
  }
  ```

#### B. Boxed Input (SaaS Administrative Standard)
- `height`: `46px`
- `padding`: `10px 16px`
- `border-radius`: `10px`
- `border`: `1.5px solid #CBD5E1`
- `background`: `#FFFFFF`
- `font-size`: `15px`
- `transition`: `border-color 0.15s ease, box-shadow 0.15s ease`
- `focus state`:
  ```css
  border-color: #0075E1;
  box-shadow: 0 0 0 4px rgba(0, 117, 225, 0.12);
  outline: none;
  ```
- `error state`:
  ```css
  border-color: #EF4444;
  box-shadow: 0 0 0 4px rgba(239, 68, 68, 0.12);
  ```

---

### 4.4 Sticky Glassmorphic Navigation Bar

Extracted from Payoneer's `.site-header` and `.bottom-header`:

- **Positioning:** `position: sticky; top: 0; z-index: 50; width: 100%;`
- **Glassmorphism Backdrop:**
  ```css
  background: rgba(255, 255, 255, 0.88);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border-bottom: 1px solid rgba(226, 232, 240, 0.8);
  ```
- **Dimensions:**
  - Desktop height: `72px`
  - Mobile height: `60px`
  - Max container width: `1280px` (`max-width: 1280px; margin: 0 auto;`)
- **Padding:**
  - Desktop: `padding: 0 40px;` (ultra-wide: `0 60px;`)
  - Tablet: `padding: 0 28px;`
  - Mobile: `padding: 0 20px;`
- **Navigation Links:**
  - Font: `14px / 20px`, SemiBold (`font-weight: 600`), `color: #1E293B`
  - Padding: `8px 16px`, `border-radius: 9999px`
  - Hover state: `background-color: #F1F5F9; color: #0075E1;`
- **CTA Cluster:**
  - Flex layout: `display: flex; align-items: center; gap: 12px;`
  - Language selector: Globe icon with Amharic / English toggle pill.
  - Secondary CTA: "Sign In" pill button (`border: 1px solid #CBD5E1; padding: 0 18px; height: 40px;`).
  - Primary CTA: "Get Started" pill button (`background: #0075E1; color: #fff; padding: 0 20px; height: 40px;`).

---

## 5. Page Layout Blueprints

### 5.1 Marketing Landing Page Blueprint (`/`)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│ 1. ANNOUNCEMENT TOP BAR: "Now supporting Ethiopian Academic Calendar 2017" │
├─────────────────────────────────────────────────────────────────────────────┤
│ 2. STICKY GLASS NAVBAR (Logo, Solutions, Features, Pricing, Lang, Sign In, CTA)│
├─────────────────────────────────────────────────────────────────────────────┤
│ 3. HERO SECTION                                                             │
│   ┌───────────────────────────────┬─────────────────────────────────────┐   │
│   │ • Eyebrow: "ETHIOPIA'S #1..." │ • Floating Mockup Stage:            │   │
│   │ • H1 Headline (clamp fluid)   │   [Card 1: Telebirr ETB 450.00]     │   │
│   │ • Subcopy (font-body-xl)      │   [Card 2: CBE Birr Instant Settle] │   │
│   │ • [Get Started] [Book Demo]   │   [Card 3: 99.4% On-Time Collection]│   │
│   │ • Trust Badge: 45+ Schools    │   [Center: Interactive Parent Phone]│   │
│   └───────────────────────────────┴─────────────────────────────────────┘   │
├─────────────────────────────────────────────────────────────────────────────┤
│ 4. TRUST & REGULATORY STRIP: Logos of CBE, Telebirr, NBE Compliance, Top Academies│
├─────────────────────────────────────────────────────────────────────────────┤
│ 5. BENTO FEATURE GRID (12-Col Responsive)                                   │
│   ┌──────────────────────────────────────────────┬──────────────────────┐   │
│   │ [Card 1 - 8 Cols]: Unified Multi-Payment Hub │ [Card 2 - 4 Cols]:   │   │
│   │ Instant digital reconcile for Telebirr/CBE   │ Parent QR Code Pay   │   │
│   ├──────────────────────┬───────────────────────┼──────────────────────┤   │
│   │ [Card 3 - 4 Cols]:   │ [Card 4 - 4 Cols]:    │ [Card 5 - 4 Cols]:   │   │
│   │ Africa's Talking SMS │ Ethio Academic Cal    │ Official PDF Reports │   │
│   │ Instant Reminders    │ Meskerem - Nehase     │ MOE-Compliant Ledger │   │
│   └──────────────────────┴───────────────────────┴──────────────────────┘   │
├─────────────────────────────────────────────────────────────────────────────┤
│ 6. HOW IT WORKS (3-Step Interactive Process)                                │
│   [1. School Sets Fee]  ───>  [2. Parent Pays Online]  ───> [3. Instant Settle]│
├─────────────────────────────────────────────────────────────────────────────┤
│ 7. ROLE-BASED EXPERIENCE TABS (School Admin | Parent | Super Admin)        │
├─────────────────────────────────────────────────────────────────────────────┤
│ 8. SOCIAL PROOF & METRICS: "ETB 25M+ Collected" | "18,000+ Students"        │
├─────────────────────────────────────────────────────────────────────────────┤
│ 9. PRICING & 30-DAY FREE TRIAL BANNER (Navy/Emerald Gradient Background)    │
├─────────────────────────────────────────────────────────────────────────────┤
│ 10. MULTI-COLUMN FOOTER (Product, Legal, Addis Ababa Office, Contact, Lang) │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

### 5.2 Split-Screen Authentication Layout (`/login`, `/register`)

The login and registration experiences use a modern **50/50 Desktop Split Layout** (collapsing to single column on mobile):

```
┌───────────────────────────────────────┬─────────────────────────────────────┐
│ LEFT COLUMN: Form Container           │ RIGHT COLUMN: FinTech Brand Visual  │
│ (White / Pearl Background, 50% Width) │ (Imperial Navy Gradient, 50% Width) │
│                                       │                                     │
│  [SchoolPay Logo]                     │  [Aurora Radial Glow Background]   │
│                                       │                                     │
│  H2: "Welcome back to SchoolPay"      │  FinTech Glass Showcase Mockup:     │
│  Sub: "Enter credentials to access"   │  ┌───────────────────────────────┐  │
│                                       │  │ [✓] Telebirr Payment Received │  │
│  Role Segmented Control:              │  │ Student: Abebe Kebede         │  │
│  [ School Admin | Parent | SuperAdmin]│  │ Amount: ETB 450.00 (Grade 5)  │  │
│                                       │  │ Status: VERIFIED & RECONCILED │  │
│  Input 1: Phone Number                │  └───────────────────────────────┘  │
│  (09... or 07... Ethiopian format)    │  ┌───────────────────────────────┐  │
│                                       │  │ CBE Birr Settlement Ledger    │  │
│  Input 2: Password or 4-Digit PIN     │  │ Monthly Influx: ETB 142,500   │  │
│                                       │  └───────────────────────────────┘  │
│  [ ] Remember me  |  Forgot PIN?      │                                     │
│                                       │  "Empowering Ethiopian Schools with │
│  [ Primary Pill Button: Sign In → ]   │   Frictionless Digital Payments."   │
│                                       │                                     │
│  Footer: "New school? Start 30-day"   │  [Security Badge: Bank-Grade 256-bit]│
└───────────────────────────────────────┴─────────────────────────────────────┘
```

---

### 5.3 Administrative Dashboard Shell (`/admin/*`, `/superadmin/*`)

The dashboard mirrors Payoneer's `myaccount` shell, replacing clunky legacy layouts with a streamlined FinTech workspace:

```
┌─────────┬───────────────────────────────────────────────────────────────────┐
│ SIDEBAR │ TOP BAR: [Breadcrumb] [Ethio/Greg Period] [Trial Tag] [Bell] [User]│
│ (240px) ├───────────────────────────────────────────────────────────────────┤
│         │ KPI SUMMARY ROW (4 Metric Cards with Progress & Accents)          │
│ [Logo]  │ ┌──────────────┬──────────────┬──────────────┬──────────────────┐ │
│         │ │ Collected    │ Collection % │ Active Count │ Overdue Balance  │ │
│ • Home  │ │ ETB 184,200  │ 94.8% (↑ 3%) │ 482 Students │ ETB 12,400 (4)   │ │
│ • Pay   │ └──────────────┴──────────────┴──────────────┴──────────────────┘ │
│ • Stud  ├──────────────────────────────────────────────┬────────────────────┤
│ • Fees  │ RECHARTS 12-MONTH COLLECTION PROGRESSION     │ PAYMENT METHODS    │
│ • Report│ (AreaChart with Emerald & Electric-Blue Fill)│ (Donut / Bar)      │
│ • Sett  │                                              │ • Telebirr: 62%    │
│         │                                              │ • CBE Birr: 28%    │
│         │                                              │ • Cash: 10%        │
│ [User]  ├──────────────────────────────────────────────┴────────────────────┤
│ [Logout]│ RECENT TRANSACTIONS TABLE (Pill Badges, Receipt Download, SMS)    │
│         │ Abebe Kebede  | Grade 5 | ETB 450.00 | Telebirr | PAID | [PDF] [📢]│
└─────────┴───────────────────────────────────────────────────────────────────┘
```

---

## 6. Tailwind CSS Architecture & Token Mapping

To implement this design system seamlessly in SchoolPay's `frontend/`, the following configuration represents the drop-in Tailwind v3 theme extension for Agent 2:

```javascript
// tailwind.config.js - SchoolPay FinTech Theme Extension
module.exports = {
  theme: {
    extend: {
      colors: {
        sp: {
          navy: {
            950: '#070C1B',
            900: '#0B132B',
            800: '#1C2541',
            700: '#243356',
            600: '#3A506B',
          },
          blue: {
            50: '#EFF6FF',
            100: '#DBEAFE',
            500: '#0075E1',
            600: '#0060BA',
            700: '#004B91',
          },
          emerald: {
            50: '#ECFDF5',
            100: '#D1FAE5',
            500: '#10B981',
            600: '#059669',
            700: '#047857',
          },
          amber: {
            50: '#FFFBEB',
            100: '#FEF3C7',
            500: '#F59E0B',
            600: '#D97706',
            700: '#B45309',
          },
          telebirr: {
            DEFAULT: '#0072BC',
            light: '#EBF5FB',
          },
          cbe: {
            DEFAULT: '#6C2D82',
            light: '#F7EEFA',
          },
          surface: {
            canvas: '#F8FAFC',
            card: '#FFFFFF',
            subtle: '#F1F5F9',
            dark: '#0B132B',
          },
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', '"Cabinet Grotesk"', 'sans-serif'],
        mono: ['"DIN Alternate"', '"Roboto Condensed"', 'monospace'],
      },
      borderRadius: {
        'pill': '9999px',
        'card-sm': '14px',
        'card': '16px',
        'card-lg': '24px',
      },
      boxShadow: {
        'subtle': '0 1px 3px rgba(0, 0, 0, 0.05), 0 10px 24px -8px rgba(15, 23, 42, 0.04)',
        'elevated': '0 20px 32px -8px rgba(15, 23, 42, 0.08), 0 1px 3px rgba(0, 0, 0, 0.04)',
        'floating': '0 12px 28px rgba(15, 23, 42, 0.12), 0 2px 6px rgba(15, 23, 42, 0.04)',
        'btn-primary': '0 4px 14px rgba(0, 117, 225, 0.25)',
        'btn-primary-hover': '0 8px 20px rgba(0, 117, 225, 0.35)',
      },
      backgroundImage: {
        'hero-aurora': 'linear-gradient(135deg, #0B132B 0%, #1C2541 45%, #064E3B 100%)',
        'fintech-action': 'linear-gradient(135deg, #0075E1 0%, #10B981 50%, #F59E0B 100%)',
        'btn-hover': 'linear-gradient(95deg, #0075E1 -20%, #10B981 130%)',
      },
    },
  },
};
```

---

## 7. Kinetic Choreography & Enterprise Conversion Modules

Payoneer's live interface derives its premier FinTech feel from subtle, continuous 60fps micro-animations, perspective transforms, and scroll-triggered physics, combined with rich enterprise conversion modules:

### 7.1 Keyframe Inventory (Audited from Payoneer Runtime)
1. **Logo & Asset Marquee (`bl-logo-ticker-scroll`)**:
   - `0% { transform: translate3d(0, 0, 0); }`
   - `100% { transform: translate3d(calc(-1 * var(--marquee-width)), 0, 0); }`
   - Smooth continuous linear translation (25s–40s duration), paused on hover (`:hover { animation-play-state: paused; }`).
2. **Drifting Aurora Orbs (`ball_move` & `ball_move_reverse`)**:
   - `0% { transform: translate(-15px, 0px) rotate(20deg) scale(1); }`
   - `50% { transform: translate(25px, -30px) rotate(-40deg) scale(1.12); }`
   - `100% { transform: translate(-15px, 0px) rotate(20deg) scale(1); }`
   - Ambient, multi-layer drifting background gradients with staggered 10s–16s timing and `blur(60px)`.
3. **Floating UI Cards & Settlement Badges (`bl-why-float-bob`)**:
   - `0%, 100% { transform: translateY(0px) rotate(0deg); }`
   - `50% { transform: translateY(-10px) rotate(1deg); }`
   - Physics-inspired levitation separating foreground action cards from static containers.
4. **Interactive 3D Perspective Hover Tilt**:
   - Card tracking mouse cursor coordinates $(x, y)$ relative to card center:
   - Rotation: $\text{rotateX} = -((y - \text{centerY}) / \text{height}) \times \text{maxTilt}^\circ$, $\text{rotateY} = ((x - \text{centerX}) / \text{width}) \times \text{maxTilt}^\circ$.
   - Radial cursor spotlight: `background: radial-gradient(circle at ${mouseX}px ${mouseY}px, rgba(255,255,255,0.08), transparent 60%)`.
5. **Scroll Reveal & Staggered Viewport Entrances**:
   - `IntersectionObserver` threshold `0.15`.
   - Initial state: `opacity: 0; transform: translateY(24px) scale(0.98); filter: blur(4px);`
   - Entered state: `opacity: 1; transform: translateY(0) scale(1); filter: blur(0);`
   - Timing: `cubic-bezier(0.16, 1, 0.3, 1)` (ease-out-expo) over `700ms` with staggered delay increments (`100ms`, `200ms`, `300ms`).
6. **Animated Numerical Counters**:
   - Eased count-up from `0` to target currency and metrics over `1600ms` triggered once in viewport.

### 7.2 Section Contrast & Background Rhythm
The page flow follows Payoneer's deliberate tonal transitions:
- **Hero Section:** `#0B132B` (Imperial Navy with Aurora mesh & drifting orbs)
- **Trust Strip & Rails:** `#FFFFFF` (Crisp White surface with continuous Marquee ticker)
- **Bento Feature Grid:** `#F8FAFC` (Pearl canvas with elevated 3D white cards)
- **Interactive Product Sandbox & Live Simulator:** `#FFFFFF` (Pure White studio canvas)
- **Enterprise Security Vault:** `#070C1B` (Obsidian deep dark vault with glowing emerald borders)
- **Pricing & ROI Calculator:** `#F8FAFC` (Interactive financial studio)
- **Enterprise Footer:** `#070C1B` (Institutional dark closing anchor)

### 7.3 Enterprise Conversion Architecture
1. **Interactive Multi-Persona Sandbox:** Tabs for Director/Owner, Accountant/Cashier, and Parent Mobile PWA.
2. **Live Settlement Pipeline Simulator:** 4-stage sequential state machine demonstrating end-to-end payment, webhook matching, PDF invoice creation, and SMS alert.
3. **Dual-Slider Financial ROI Calculator:** Real-time formula mapping student headcount and average tuition to monthly volume, cash collection boost, and admin hours saved against the flat ETB 1,500/month subscription.
4. **Institutional Security Vault:** Highlighting JWT isolation, cryptographic audit logging, PostgreSQL row-level security, and OWASP defenses.
5. **Buyer FAQ Accordion:** Addressing core Ethiopian private school operational questions in both English and Amharic.

---

## 8. Exact REA Color & Computed Palette Tokens (Audited from Live Payoneer Runtime)

Direct inspection of `https://www.payoneer.com` CSS variable declarations and computed styles yielded the exact institutional palette:

### 8.1 Core Brand & Canvas Tokens
- **Payoneer Corporate Navy:** `#002244` (Deep authoritative navy header/nav accent)
- **Deep Obsidian Canvas:** `#070D1B` / `#15151B` (Used for institutional security vault and footer)
- **Primary Vibrant Blue:** `#0092F4` (`--wp--preset--color--payoneer-blue`)
- **Primary Cobalt Accent:** `#0033FF` (`--wp--preset--color--primary-blue`)
- **Vibrant Accent Cyan:** `#00B2E3` (High-contrast tech accent)
- **Iconic Action Orange:** `#FF4800` (`--wp--preset--color--payoneer-orange` - Payoneer signature conversion color)
- **Vivid Success Green:** `#20DC86` (`--wp--preset--color--payoneer-green` / `#15C474`)
- **Secondary Gradient Purple:** `#DA54D8` (`--wp--preset--color--payoneer-purple`) & `#7762CB`
- **Light Surface Background:** `#F4F6F8` / `#F8FAFC` (Clean, high-end daylight contrast canvas)
- **Card Surface:** `#FFFFFF` (Pure white card face with 1px border)
- **Divider & Card Border:** `#E1E7EC` (Crisp subtle separation)
- **Main Body Text:** `#1A2B3C` / `#212529` (High legibility charcoal body text)
- **Secondary Muted Text:** `#5C6F84` / `#606060` (Neutral subtitle & metadata label text)

### 8.2 Audited CSS Drop Shadows & Elevation
- **Card Base Elevation:** `0 1px 3px rgba(0, 34, 68, 0.05), 0 10px 24px -8px rgba(15, 23, 42, 0.04)`
- **Card Hover Elevation:** `0 4px 12px rgba(0, 34, 68, 0.08), 0 20px 32px -8px rgba(15, 23, 42, 0.08)`
- **Payoneer Multi-Layer Soft Drop:** `0 2px 8px rgba(0, 34, 68, 0.06)`
- **Border Treatment:** `1px solid #E1E7EC` (Subtle, non-distracting containment)

### 8.3 Exact Multi-Stop Gradients
- **Payoneer Action Stream:** `linear-gradient(90deg, #0092F4 0%, #20DC86 50%, #DFD902 100%)`
- **Payoneer Conversion Burst:** `linear-gradient(90deg, #FF4800 0%, #DA54D8 50%, #0092F4 100%)`
- **Dark Vault Gradient:** `linear-gradient(135deg, #070D1B 0%, #0B132B 50%, #15151B 100%)`

---

## 9. Compliance & Implementation Boundaries

1. **Brand Separation & Intellectual Property:**
   - Under no circumstances shall Payoneer trademarked wordmarks, proprietary SVG logos, or minified production asset bundles be copied into `frontend/src`.
   - SchoolPay maintains its own identity as an Ethiopian FinTech platform designed specifically for school fee collection, Telebirr/CBE Birr integration, and dual Ethiopian/Gregorian calendar workflows.
2. **Strict Component Isolation:**
   - All components must be implemented using React 18, TypeScript strict mode (zero `any` types), and Tailwind CSS utility classes.
   - TanStack Query v5 object syntax (`useQuery({ queryKey: [...], queryFn: ... })`) must be preserved across all data-fetching layers.
