# Historical launch scorecard

**Superseded.** For the current decision use [Pilot status](pilot-status.md). The scores, test counts and fee defaults below describe an earlier build.

**Updated:** 2026-11-28 (Branch: `phase12-step1`)  
**Rule:** No checkbox is marked `[x]` without verified code or command evidence in this repository.

---

## 1. Criterion-by-Criterion Scorecard

| Criterion | Prior Audit | Current Score | Evidence & Observed State |
|---|---|---|---|
| **Payments (Chapa Temporary Rail)** | 2/10 | **7.5/10** | `ChapaGatewayAdapter` implements real `POST /v1/transaction/initialize`, `GET /v1/transaction/verify/{tx_ref}`, and constant-time HMAC-SHA256 webhook verification (`x-chapa-signature` / `Chapa-Signature`). `ADDED_TO_PARENT` fee pass-through (historical default, now zero unless configured) & single-merchant settlement implemented. Telebirr/CBE active initiation disabled (`TELEBIRR_ENABLED=false`, `CBE_ENABLED=false`). Verified by 9 new Chapa unit/IT tests (`ChapaGatewayAdapterTest`, `ChapaPaymentFlowIT`). **Gap:** No live `CHASECK_TEST-*` / `CHAPA_SECRET_KEY` tested against `api.chapa.co` yet (`CHAPA_SANDBOX=true` default in dev). |
| **Security & Access Control** | 7/10 | **8.0/10** | Removed `https://*.vercel.app` CORS wildcard (`CorsConfig.java`); replaced 4 unbounded `ConcurrentHashMap` buckets with Caffeine caches (`RateLimitService.java`); fixed `RateLimitFilter` broad `RuntimeException` -> `429` bug; tightened REST API CSP; added `ProductionConfigValidator` SameSite/CORS checks; resolved all 11 high npm advisories (`npm audit --audit-level=high` exits `0`). **Gaps:** CSRF disabled (relies on `SameSite=Lax` + CORS); RLS policies (`V5`) written but inactive (`app.rls.enabled=false`); no third-party pen test. |
| **CI/CD & DevOps** | 4/10 | **7.5/10** | Removed `\|\| true` from OWASP dependency check (`.github/workflows/ci.yml`); added `frontend-security-scan` (`npm audit --audit-level=high`); gated CD strictly on CI success on `main`; replaced `:latest` deploy tags with immutable git SHA tags; added bounded health-check loop + automatic rollback (`cd.yml`). **Gap:** Single-droplet target; live DigitalOcean droplet & TLS certbot provisioning not yet executed. |
| **QA & Test Coverage** | 5/10 | **8.0/10** | Backend suite verified at **359 tests, 0 failures, 0 errors, 0 skipped** across **71** Surefire suites (`./mvnw test -q`). Frontend Vitest + Testing Library wired (`happy-dom`) with **8/8 passing tests** (`LoginPage.test.tsx`, `ParentPayPage.test.tsx`), `0` TypeScript errors, `jacoco-maven-plugin` configured. **Gap:** No Playwright E2E run against a live staging environment yet. |
| **Reliability & Scale Readiness** | 5/10 | **7.0/10** | `perf/run_baseline.py` + `perf/k6-baseline.js` created; local smoke load measured `1,614.27 req/s` on `/api/health` (`p95=46.9ms`, `0%` errors). Fixed `AdvisoryLockService` JDBC connection leak; added `SchedulerConfig` (`poolSize=4`) & `AsyncConfig` (`queueCapacity=500`, `CallerRunsPolicy`). Serialized HikariCP sizing (`10` default, `15` staging, `25` prod), `open-in-view=false`, Caffeine `maximumSize=2000`, and `V15__reliability_indexes.sql` (9 composite indexes). **Gaps:** `PendingPaymentExpiryService.findAll()` and `DashboardService.findBySchoolId()` full-table scans remain (low risk for 1–2 pilot schools, must be refactored before 30+ schools); 500-VU `k6` load test not yet executed against staging. |

**Overall Engineering Robustness:** **~8.0/10**  
**Overall Pilot Launch Readiness (1–2 Schools):** **7.5/10** (Conditional Go once Chapa test/live keys & droplet secrets are provisioned)

---

## 2. Verified Checklist

### Security
- [x] JWT access + refresh token rotation (`JwtUtil`, `RefreshTokenService`)
- [x] Caffeine-bounded rate limiting (`RateLimitService`, `RateLimitFilter` scoped to `RateLimitExceededException`)
- [x] BCrypt password hashing & Jsoup input sanitization
- [x] Strict CORS origin allowlist (`CorsConfig` wired to `${app.cors.allowed-origins}`, no `*.vercel.app` wildcard)
- [x] Security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy`)
- [x] Immutable audit logging (`AuditLogService` + `CrossTenantAttackIT`)
- [x] Tenant isolation (`school_id` from JWT + `TenantIsolationArchitectureTest` + `CrossTenantAttackIT`)
- [x] `npm audit --audit-level=high` exits `0` (0 high/critical advisories; 4 moderate dev-only advisories in `vite-plugin-pwa`/`workbox-build`)
- [ ] PostgreSQL Row-Level Security active in production (`app.rls.enabled=false`; requires non-superuser DB role per `docs/rls-activation.md`)
- [ ] Third-party penetration test
- [ ] Production SSL/TLS configured on droplet

### Backend & Database
- [x] Spring Boot 3.5 / Java 17 (`./mvnw test -q`: **359 tests, 0 failures, 0 errors, 0 skipped**)
- [x] Flyway migrations `V1`–`V15` validated (`V15__reliability_indexes.sql` adds 9 composite indexes)
- [x] HikariCP pool sized (`10` default, `15` staging, `25` prod) and `spring.jpa.open-in-view=false`
- [x] Multi-threaded `SchedulerConfig` (`poolSize=4`), `AsyncConfig` (`queueCapacity=500`), `AdvisoryLockService` leak fixed
- [x] Health check endpoint (`/api/health`, `/actuator/health`)
- [ ] Refactor `PendingPaymentExpiryService.findAll()` & `DashboardService.findBySchoolId()` before 30+ school scale

### Frontend
- [x] React 19 + Vite 8 PWA (`npx tsc --noEmit` 0 errors, `npm run build` 1086 modules, entry bundle `156.97 kB` / `38.13 kB` gzip)
- [x] Vitest + React Testing Library (`npm test`: **2 files, 8/8 tests passing**)
- [x] Route-level `React.lazy()` code splitting & 15-minute admin idle timeout (`useIdleTimeout`)
- [x] Live rail config (`GET /api/reference/client-config`) & Chapa checkout UI (`ParentPayPage`, `ParentPaymentResultPage`)
- [ ] Upgrade CI/local Node.js from `20.18.0` to `>=20.19.0` or `22.12+` (Vite 8 engine requirement)

### Payments (Chapa Temporary Gateway)
- [x] `ChapaGatewayAdapter` (`POST /v1/transaction/initialize`, `GET /v1/transaction/verify/{tx_ref}`, HMAC-SHA256 `x-chapa-signature` / `Chapa-Signature`)
- [ ] Verify school fee policy, payer permission and any legacy environment overrides. The default Chapa surcharge is zero.
- [x] Single platform Chapa merchant account (no `subaccounts` split)
- [x] Telebirr/CBE direct initiation disabled by default (`TELEBIRR_ENABLED=false`, `CBE_ENABLED=false`, code preserved)
- [x] Backend unit & integration tests (`ChapaGatewayAdapterTest`, `ChapaPaymentFlowIT`)
- [ ] Provision `CHAPA_SECRET_KEY` (test & live) and `CHAPA_WEBHOOK_SECRET` and verify end-to-end against `api.chapa.co`

### Operations & CI/CD
- [x] CI security gates enforced (`OWASP` check without `|| true`, `npm audit --audit-level=high`)
- [x] CD gated on CI pass on `main` with immutable SHA image tags, bounded health-check loop, and automatic rollback
- [ ] Provision DigitalOcean droplet, DNS, TLS (Certbot), and GitHub Secrets (`CHAPA_*`, `DB_*`, `JWT_SECRET`, `AT_*`)
- [ ] Run `perf/k6-baseline.js` `deadline-500` scenario against staging

---

## 3. Remaining Launch Blockers

1. **Chapa Credentials & Live Smoke Test (Hard Blocker):** Provision `CHAPA_SECRET_KEY` and `CHAPA_WEBHOOK_SECRET`, set `CHAPA_SANDBOX=false` in staging, and complete one real test transaction + webhook callback against `api.chapa.co`.
2. **Infrastructure & Secrets Provisioning (Hard Blocker):** Provision DigitalOcean droplet, domain/DNS, TLS via Certbot, and production GitHub Secrets (`DB_URL`, `JWT_SECRET`, `CHAPA_SECRET_KEY`, `CHAPA_WEBHOOK_SECRET`, `AT_API_KEY`, `APP_CORS_ALLOWED_ORIGINS`).
3. **Full-Table Scans Before 30+ School Scale (Scale Blocker, Non-Blocker for 1–2 School Pilot):** Replace `PendingPaymentExpiryService.findAll()` and `DashboardService.findBySchoolId()` with targeted/aggregated queries before onboarding 30+ schools.
4. **PostgreSQL RLS Activation (Defense-in-Depth):** Switch production DB connection away from `postgres` superuser to a restricted role and enable `app.rls.enabled=true` per `docs/rls-activation.md`.

---

## 4. Go / No-Go Recommendation (1–2 School Pilot)

**Recommendation: CONDITIONAL GO for a 1–2 school pilot (NO-GO for un-keyed public launch).**

- **Why Conditional Go for Pilot:** All 359 backend tests and 8/8 frontend tests pass, CI/CD now blocks high vulnerabilities and deploys immutable SHA images with rollback, HikariCP/indexes/rate-limiting are hardened, and the Chapa Hosted Checkout flow (with parent-pays convenience fee and signature verification) is implemented and verified with `MockRestServiceServer` and PostgreSQL ITs. With 1–2 pilot schools (~1,000–2,000 students), the remaining `findAll()` queries will not saturate memory or DB connections.
- **Conditions Required Before Turning On Real Traffic:**
  1. Add Chapa `CHASECK_TEST-*` keys to staging, run one end-to-end test payment + webhook callback, then switch to live `CHAPA_SECRET_KEY` + `CHAPA_WEBHOOK_SECRET` with `CHAPA_SANDBOX=false`.
  2. Confirm the exact Chapa commission rate in `CHAPA_DEFAULT_FEE_PERCENT` / `CHAPA_DEFAULT_FEE_FLAT`.
  3. Provision the droplet, HTTPS/TLS, and production secrets, and rotate the default super-admin password.
