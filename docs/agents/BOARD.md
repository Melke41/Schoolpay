# SchoolPay Launch-Readiness Engineering Board

**Last Updated:** 2026-11-28  
**Lead Engineer Baseline Run (`phase12-step1`):**
- Backend tests (`cd backend && ./mvnw test -q`): **333 tests run, 0 failures, 0 errors, 0 skipped** (across 69 `.java` test files / 328 `@Test` declarations).
- Frontend baseline (`cd frontend && npm ci --no-audit && npx tsc --noEmit && npm run build`): **0 TypeScript errors**, Vite entry bundle **173.98 kB** (`43.23 kB` gzip).
- Frontend `npm audit`: **18 advisories** (11 high, 6 moderate, 1 low).

---

## Step 1 Stakeholder Decisions (Locked In)
- **(a) Chapa Commission Bearer:** **Parent bears commission** (convenience fee added on top of tuition at checkout using `PlatformFeeMode.ADDED_TO_PARENT` so school receives 100% of tuition).
- **(b) Settlement Model:** **Single platform Chapa merchant account** (funds settle to SchoolPay's Chapa balance; SchoolPay settles net school balances weekly/manually).
- **(c) Chapa Keys:** **No Chapa account/test keys yet** — implement real HTTP integration strictly against official Chapa docs (`https://developer.chapa.co/`) with WireMock/MockRestServiceServer test coverage and `CHAPA_SANDBOX` dev fallback until `CHAPA_SECRET_KEY` & `CHAPA_WEBHOOK_SECRET` are added in env / GitHub Secrets.
- **(d) Target Load Sizing:** **Scale Target: 30+ schools, ~1,000+ students/school (30,000+ students), ~500+ concurrent parents at fee deadline**.
- **(e) Chapa Checkout Scope:** **Parent tuition fee checkout only** (school SaaS subscription remains bank transfer / manual review for now).

---

## 1. Active Task Board

| ID | Owner | Branch | Status | Depends On | Acceptance Criteria |
|---|---|---|---|---|---|
| **SEC-01** | Security | `agent/security/hardening` | `IN-PROGRESS` | — | Tighten CORS wildcards (`https://*.vercel.app`), verify Cookie/JWT/CSRF posture, bound RateLimitService memory (Caffeine/LRU), triage npm audit advisories, verify `./mvnw test` + report. |
| **QA-01** | QA | `agent/qa/baseline-tests` | `IN-PROGRESS` | — | Verify backend test & coverage baseline, add missing webhook/rate-limit/cross-tenant regression tests, prepare Vitest + smoke test proposal for `package.json`. |
| **OPS-01** | DevOps | `agent/devops/pipeline-hardening` | `IN-PROGRESS` | — | Remove `\|\| true` from CI OWASP check, gate CD strictly on CI pass, replace `:latest` deploy tags with immutable SHA tags, improve health verify loop + rollback docs. |
| **REL-01** | Reliability | `agent/reliability/perf-baseline` | `IN-PROGRESS` | — | Create `perf/` scripts & execute smoke load test, size HikariCP (`max-pool-size=3` -> sized for 500 concurrent parents), Caffeine cache, schedulers, & query indexes; publish load & bottleneck report. |
| **PAY-01** | Payments | `agent/payments/chapa-adapter` | `IN-PROGRESS` | Step 1 answered | Implement `ChapaGatewayAdapter` (`https://api.chapa.co/v1/transaction/initialize` & `/verify/{tx_ref}`, HMAC-SHA256 `x-chapa-signature`/`Chapa-Signature`), parent-pays commission pass-through, single-merchant model, disable Telebirr/CBE active initiation (`TELEBIRR_ENABLED=false`, `CBE_ENABLED=false` while keeping code), update `ParentPayPage.tsx` for Chapa + fee breakdown, publish contract below for QA-02. |
| **QA-02** | QA | `agent/qa/chapa-tests` | `BLOCKED` | `PAY-01` contract published | Unit & integration tests for Chapa initiation, convenience fee (`ADDED_TO_PARENT`), webhook signature verify, replay, amount mismatch, disabled Telebirr/CBE rails + frontend Vitest tests. |

---

## 2. Shared-File Serialization Queue (Lead Only Applies)

| Request ID | Requesting Agent | Shared File | Requested Change | Status |
|---|---|---|---|---|
| *Pending reports* | — | `pom.xml`, `package.json`, `application*.properties`, `SecurityConfig.java` (webhook `permitAll`), `V15__*` | Lead applies after reviewing reports | `OPEN` |

---

## 3. Published Contracts (For Cross-Agent Dependencies)

- *Waiting for `PAY-01` completion report to publish exact `ChapaGatewayAdapter` & `/api/payments/*` contract for `QA-02`.*
