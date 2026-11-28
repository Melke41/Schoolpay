# SchoolPay Launch-Readiness Engineering Board

**Last Updated:** 2026-11-28  
**Lead Engineer Baseline Run (`phase12-step1`):**
- Backend tests (`cd backend && ./mvnw test -q`): **333 tests run, 0 failures, 0 errors, 0 skipped** (across 69 `.java` test files / 328 `@Test` declarations).
- Frontend baseline (`cd frontend && npm ci --no-audit && npx tsc --noEmit && npm run build`): **0 TypeScript errors**, Vite entry bundle **173.98 kB** (`43.23 kB` gzip).
- Frontend `npm audit`: **18 advisories** (11 high, 6 moderate, 1 low).
- Live local baseline: Telebirr & CBE gateways remain stubs (`TODO(GATEWAY-DOCS)`), `frontend` has 0 tests, `perf/` does not exist yet, CI OWASP scan ignores failure (`|| true`), CD deploys `:latest`.

---

## 1. Active Task Board

| ID | Owner | Branch | Status | Depends On | Acceptance Criteria |
|---|---|---|---|---|---|
| **SEC-01** | Security | `agent/security/hardening` | `IN-PROGRESS` | — | Tighten CORS wildcards (`https://*.vercel.app`), verify Cookie/JWT/CSRF posture & document exact SameSite + CORS guarantees, audit/fix rate limiter memory bounds (bounded LRU/Caffeine eviction instead of unbounded `ConcurrentHashMap`), propose exact npm high-advisory remediation for `package.json`, verify `./mvnw test` + report. |
| **QA-01** | QA | `agent/qa/baseline-tests` | `IN-PROGRESS` | — | Establish true backend coverage & Surefire baseline report, add missing edge-case tests in `backend/src/test/**` (webhook tampering / replay / CORS / rate-limit bounds), design & prepare Vitest + smoke test harness (request `frontend/package.json` deps via Section 2 below), publish baseline QA report. |
| **OPS-01** | DevOps | `agent/devops/pipeline-hardening` | `IN-PROGRESS` | — | Fix CI security scan (remove `\|\| true` / `continue-on-error` blind bypass or fail on verified un-suppressed CVSS >= 9), gate CD strictly on CI success + eliminate `:latest` deploy tags in favor of immutable SHA tags, replace hardcoded `sleep` checks with real HTTP health verification + rollback procedure docs. |
| **REL-01** | Reliability | `agent/reliability/perf-baseline` | `IN-PROGRESS` | — | Create `perf/` with executable load-test scripts targeting SchoolPay auth/parent/admin endpoints, execute smoke/baseline load test against local backend (`:8080`) or document sizing math, audit HikariCP (`maximum-pool-size=3`) / Caffeine / `@Scheduled` bottlenecks & non-payment queries, publish load & bottleneck report. |
| **PAY-01** | Payments | `agent/payments/chapa-adapter` | `BLOCKED (STEP 1)` | Human Step 1 answers | Implement `ChapaGatewayAdapter` (hosted checkout) via `PaymentGatewayAdapter` cleanly, disable Telebirr/CBE adapters (`enabled=false`) while keeping code intact, publish Chapa adapter contract in Section 3 below for QA, verify webhook signature (Chapa docs cited) & idempotency. |
| **QA-02** | QA | `agent/qa/chapa-tests` | `BLOCKED` | `PAY-01` adapter contract in Section 3 | Unit & integration tests for `ChapaGatewayAdapter` initiation, webhook signature validation, amount mismatch quarantine, idempotency, and disabled Telebirr/CBE behavior + frontend payment test coverage. |

---

## 2. Shared-File Serialization Queue (Lead Only Applies)

| Request ID | Requesting Agent | Shared File | Requested Change | Status |
|---|---|---|---|---|
| *None yet* | — | — | Agents append requests in their report & notify Lead | — |

---

## 3. Published Contracts (For Cross-Agent Dependencies)

- *Awaiting `PAY-01` Chapa adapter interface / config contract after Step 1 Stakeholder Answers.*
