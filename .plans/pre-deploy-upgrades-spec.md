# SchoolPay Pre-Deployment Upgrades Specification

**Created:** 2026-11-28  
**Base Branch:** `phase12-step1`  
**Methodology:** Parallel 6-Agent Architecture (1 Lead Approval Manager + 5 Specialist Subagents on 5 isolated feature branches)  
**Skills Applied:** `/interview`, `/reverse-engineer-anything`, `/better-ui`, `/agentation`

---

## 1. Stakeholder Interview Decisions

1. **Production Hosting & CSP (`#1 Security`):**
   - Split-hosting model: Vercel frontend + Railway/Render/API subdomain (`https://api.schoolpay.et`, `https://*.schoolpay.et`, `https://*.up.railway.app`, `https://*.onrender.com`).
   - Also keep `nginx.conf` aligned for Docker/VPS fallback and allow Google Fonts (`https://fonts.googleapis.com` styles, `https://fonts.gstatic.com` fonts).

2. **Dual-Track Entry & Parent UX (`#3 UI/UX`):**
   - Add a subtle, non-cluttered Brightwheel-inspired Parent fast-link directly below the hero school registration form on `/` (`"Parent paying school fees? Go to Parent Portal →"` linking to `/login?tab=parent`, bilingual `EN | አማ`).
   - In `/login`, read `?tab=parent` or `?tab=admin` URL query parameters; if `?tab=parent` OR mobile viewport (`< 768px` without `?tab=admin`), auto-select `'parent'` tab on mount.

3. **Cashier Idle Session Lock & Live Payment Rail Toggles (`#4 Security + Operations`):**
   - **Security (`#4a`):** 15-minute idle auto-logout on `SCHOOL_ADMIN` / `SUPER_ADMIN` sessions via `useIdleTimeout` (`schoolpay_last_active` in `localStorage` synced across browser tabs), showing a 60-second warning toast at minute 14 before executing `logout()` + redirect to `/login`.
   - **Operations (`#4b`):** Add `GET /api/reference/client-config` backed by Spring Boot properties/env vars (`telebirrEnabled`, `cbeEnabled`, `bankTransferEnabled`, `maintenanceBanner`) so rails can be toggled without a frontend redeploy.

4. **Agentation & Git Merge Workflow:**
   - Install `agentation` as dev-only dependency mounted only when `import.meta.env.DEV` is true (`endpoint="http://localhost:4747"`), wired cleanly without bloating production bundles.
   - All 5 feature branches branch off `phase12-step1` and merge cleanly back into `phase12-step1` after Lead Agent verification & approval.

---

## 2. Parallel 6-Agent Branch Plan

| Agent | Role | Git Branch | Exclusive Files Owned |
|---|---|---|---|
| **Agent 1 (Lead)** | Lead Architect & Approval Manager | `phase12-step1` (integrator) | `.plans/pre-deploy-upgrades-spec.md`, merge & QA gate |
| **Agent 2** | Security CSP & SEO Engineer | `feat/security-csp-seo` | `frontend/vercel.json`, `frontend/nginx.conf`, `frontend/public/robots.txt` |
| **Agent 3** | Performance & Bundle Engineer | `feat/perf-bundle-splitting` | `frontend/vite.config.ts`, `frontend/src/App.tsx` |
| **Agent 4** | UX Polish & Agentation Engineer | `feat/ux-dual-entry-agentation` | `frontend/package.json`, `frontend/package-lock.json`, `frontend/src/main.tsx`, `frontend/src/components/common/DevAgentationToolbar.tsx`, `frontend/src/pages/LandingPage.tsx`, `frontend/src/pages/auth/LoginPage.tsx` |
| **Agent 5** | Session Security Engineer | `feat/security-idle-timeout` | `frontend/src/hooks/useIdleTimeout.ts`, `frontend/src/components/layout/AdminLayout.tsx` |
| **Agent 6** | Ops Reliability & Flags Engineer | `feat/ops-client-config` | `backend/src/main/resources/application.properties`, `backend/src/main/java/com/schoolpay/controller/ReferenceController.java`, `backend/src/test/java/com/schoolpay/ClientConfigControllerTest.java`, `frontend/src/api/config.ts`, `frontend/src/pages/parent/ParentPayPage.tsx` |

---

## 3. Acceptance Criteria Before Merge

1. `cd frontend && npx tsc -b && npm run build` passes with **0 errors** after each branch and after merging all 5 branches.
2. `cd backend && ./mvnw test` passes with **0 failures**.
3. Initial landing/parent JS chunk size significantly reduced below 500 KB via vendor + route chunking.
4. `agentation` is guarded behind `import.meta.env.DEV` and absent from production bundles.
5. Every UI change adheres to `/better-ui` rules (`enabled:active:scale-[0.96]`, exact property transitions, `prefers-reduced-motion` compliance).
