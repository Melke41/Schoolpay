# SchoolPay Launch-Readiness Engineering Board

**Last Updated:** 2026-11-28  
**Lead Engineer Baseline Run (`phase12-step1`):**
- Backend tests (`cd backend && ./mvnw test -q`): **333 tests run, 0 failures, 0 errors, 0 skipped** (across 69 `.java` test files / 328 `@Test` declarations).
- Post-merge verification (`SEC-01`, `QA-01`, `OPS-01`, `REL-01`, `PAY-01`, `QA-02` + Lead shared-file serialization): **359 backend tests run, 0 failures, 0 errors, 0 skipped** across **71** Surefire suites; **8/8 frontend Vitest tests passed** (`LoginPage.test.tsx`, `ParentPayPage.test.tsx`).
- Frontend baseline (`cd frontend && npm ci --no-audit && npx tsc --noEmit && npm run build`): **0 TypeScript errors**, Vite entry bundle **156.68 kB** (`38.10 kB` gzip) after route splitting.
- Frontend `npm audit --audit-level=high`: **0 high/critical advisories** (11 high advisories resolved via `npm audit fix`; 4 moderate dev-only advisories remain in `vite-plugin-pwa`/`workbox-build`).

---

## Step 1 Stakeholder Decisions (Locked In)
- **(a) Chapa Commission Bearer:** **Parent bears commission** (convenience fee added on top of tuition at checkout using `PlatformFeeMode.ADDED_TO_PARENT` so school receives 100% of tuition).
- **(b) Settlement Model:** **Single platform Chapa merchant account** (funds settle to SchoolPay's Chapa balance; SchoolPay settles net school balances weekly/manually).
- **(c) Chapa Keys:** **No Chapa account/test keys yet** — implement real HTTP integration strictly against official Chapa docs (`https://developer.chapa.co/`) with `MockRestServiceServer` test coverage and `CHAPA_SANDBOX` dev fallback until `CHAPA_SECRET_KEY` & `CHAPA_WEBHOOK_SECRET` are added in env / GitHub Secrets.
- **(d) Target Load Sizing:** **Scale Target: 30+ schools, ~1,000+ students/school (30,000+ students), ~500+ concurrent parents at fee deadline**.
- **(e) Chapa Checkout Scope:** **Parent tuition fee checkout only** (school SaaS subscription remains bank transfer / manual review for now).

---

## 1. Active Task Board

| ID | Owner | Branch | Status | Depends On | Acceptance Criteria |
|---|---|---|---|---|---|
| **SEC-01** | Security | `agent/security/hardening` | `MERGED` | — | Tightened CORS wildcards, Caffeine-bounded `RateLimitService`, scoped `RateLimitFilter` catch, `ProductionConfigValidator` checks, npm high-advisory fix. |
| **QA-01** | QA | `agent/qa/baseline-tests` | `MERGED` | — | Verified 333-test baseline, added +17 backend regression tests (`350` total), designed frontend Vitest + E2E plan. |
| **OPS-01** | DevOps | `agent/devops/pipeline-hardening` | `MERGED` | — | Removed `\|\| true` from OWASP CI check, added frontend audit job, gated CD on CI pass, immutable SHA tags, bounded health-check + rollback. |
| **REL-01** | Reliability | `agent/reliability/perf-baseline` | `MERGED` | — | Created `perf/` suite, ran live smoke benchmarks (`1,614 req/s` on `/api/health`), hardened `SchedulerConfig`/`AsyncConfig`/`AdvisoryLockService`, queued HikariCP + `V15` indexes. |
| **PAY-01** | Payments | `agent/payments/chapa-adapter` | `MERGED` | Step 1 answered | Implemented `ChapaGatewayAdapter` + `ChapaPaymentService`, `ADDED_TO_PARENT` commission pass-through, single-merchant model, disabled Telebirr/CBE active initiation, updated `ParentPayPage.tsx` & `ParentPaymentResultPage.tsx`. |
| **QA-02** | QA | `agent/qa/chapa-tests` | `MERGED` | `PAY-01` contract published | Added 9 backend Chapa unit/IT tests (`ChapaGatewayAdapterTest`, `ChapaPaymentFlowIT`) + `happy-dom` Vitest suite (8 tests in `LoginPage.test.tsx`, `ParentPayPage.test.tsx`). |

---

## 2. Shared-File Serialization Queue (Lead Only Applies)

| Request ID | Requesting Agent | Shared File | Requested Change | Status |
|---|---|---|---|---|
| **REQ-REL-01** | Reliability (`REL-01`) | `application*.properties` | HikariCP `max-pool-size` (`3→10` default, `15` staging, `25` prod), `open-in-view=false`, Caffeine `maximumSize=2000`. | `MERGED` (`b7baa0a`) |
| **REQ-REL-02** | Reliability (`REL-01`) | `V15__reliability_indexes.sql` | Add 9 composite indexes for `payments`, `students`, `student_charges`, `audit_logs`. | `MERGED` (`b7baa0a`) |
| **REQ-QA-01** | QA (`QA-01`) | `frontend/package.json`, `backend/pom.xml` | Install `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `jsdom`; add `jacoco-maven-plugin`. | `MERGED` (`b7baa0a`) |
| **REQ-PAY-01** | Payments (`PAY-01`) | `SecurityConfig.java`, `application*.properties` | Permit `POST /api/payments/webhook/chapa` and `/api/payments/sandbox/confirm/chapa/**`; add `payment.telebirr.enabled`, `payment.cbe.enabled`, `payment.chapa.*`. | `MERGED` (`37d7723`) |
| **REQ-QA-02** | QA (`QA-03`) | `backend/pom.xml` | Add `jacoco:check` execution on `verify` with package thresholds slightly under measured baseline (`com.schoolpay.gateway` LINE `0.55`, `com.schoolpay.config` LINE `0.60`, `PaymentProcessingService` LINE `0.85`). | `REQUESTED` |
| **REQ-QA-03** | QA (`QA-03`) | `frontend/package-lock.json` | Regenerate lockfile / include `@oxlint/binding-linux-x64-gnu` optional dependency so `npm run lint` (`oxlint`) runs on Linux x64 CI runners without `MODULE_NOT_FOUND`. | `REQUESTED` |

---

## 3. Published Contracts (For `QA-02` Handoff)

### `ChapaGatewayAdapter` (`com.schoolpay.gateway.ChapaGatewayAdapter`)
- `getGatewayName()` -> `"CHAPA"`, `supports(method)` -> `"CHAPA"` (case-insensitive).
- Constructors: `@Autowired ChapaGatewayAdapter(PaymentConfig, ObjectMapper, PaymentRepository, RestClient.Builder)` (compatible with `MockRestServiceServer.bindTo(restClientBuilder)`) and 3-arg unit-test constructor.
- `initiate(PaymentInitiationRequest)`:
  - Rejects (`IllegalStateException`) if `!chapaEnabled` or (`!chapaSandboxMode && chapaSecretKey.isBlank()`).
  - Sandbox: returns `http://localhost:5173/parent/payment/sandbox?txRef={txRef}&amount={gross}&method=CHAPA` (`sandboxMode=true`).
  - Live: `POST {chapaBaseUrl}/transaction/initialize` with `Authorization: Bearer {chapaSecretKey}`; omits `subaccounts`; expects `{"status":"success","data":{"checkout_url":"..."}}`.
- `verifyWebhookSignature(payload, headers)`:
  - `true` when `chapaSandboxMode=true`.
  - When `chapaSandboxMode=false`: requires non-blank `chapaWebhookSecret`; verifies `x-chapa-signature` (`HMAC_SHA256(secret, rawPayload)` lowercase hex) using `MessageDigest.isEqual`, or falls back to `Chapa-Signature` (`HMAC_SHA256(secret, secret)` or `HMAC_SHA256(secret, rawPayload)`).
- `parseWebhook(payload, headers)`: parses `tx_ref` (fallback `txRef`/`trx_ref`), `status` (`"success"`->`"SUCCESS"`, `"failed"`/`"failed/cancelled"`/`"cancelled"`/`"refunded"`/`"reversed"`->`"FAILED"`, else `"PENDING"`), `amount`, `reference`.
- `queryStatus(txRef)`: Live `GET {chapaBaseUrl}/transaction/verify/{txRef}` (`PAID` / `FAILED` / `PENDING` / `UNKNOWN`).

### REST Endpoints (`/api/payments/*`)
- `GET /api/payments/rails` (Authenticated `PARENT`/`SUPER_ADMIN`) -> `ApiResponse<PaymentRailsResponse>`
- `GET /api/payments/quote?studentId=&feeTypeId=&month=&year=&amount=&paymentMethod=CHAPA` -> `ApiResponse<PaymentQuoteResponse>`
- `POST /api/payments/initiate` (defaults to `"CHAPA"`; `"TELEBIRR"`/`"CBE"` rejected when disabled) -> `ApiResponse<PaymentInitResponse>`
- `GET /api/payments/status/{txRef}` -> `ApiResponse<PaymentResponse>` (triggers Chapa verify sync when `CHAPA`, `PENDING`, and `!chapaSandboxMode`)
- `POST /api/payments/webhook/chapa` -> `200 "success"` (or `401` on invalid signature in non-sandbox mode)
- `POST /api/payments/sandbox/confirm/chapa/{txRef}` -> `200` in sandbox mode, `404` when `chapaSandboxMode=false`

---

## 4. QA Test Commands for CI (DevOps Reference)
- **Backend unit + integration suite:** `cd backend && ./mvnw test` (372 tests, 0 failures, 0 errors, 0 skipped)
- **Backend coverage report:** `cd backend && ./mvnw test jacoco:report` (report at `backend/target/site/jacoco/jacoco.xml`)
- **Backend targeted Chapa & security guards:** `cd backend && ./mvnw test -Dtest="ChapaGatewayAdapterTest,ChapaPaymentFlowIT,ChapaWebhookContractIT,SecurityRegressionGuardsIT,ProductionConfigValidatorTest"`
- **Frontend unit/component tests:** `cd frontend && npm ci --no-audit && npm test` (6 files, 22 tests)
- **Frontend type-check & build:** `cd frontend && npm run type-check && npm run build`
- **Frontend lint (blocked on Linux x64 until `REQ-QA-03`):** `cd frontend && npm run lint`
- **E2E Playwright (against `docker compose up -d` + Chapa HTTP mock):**
  1. `cd e2e && npm ci && npx playwright install --with-deps chromium`
  2. `CHAPA_MOCK_PORT=4010 node e2e/chapa-mock-server.mjs &`
  3. `cd e2e && npm run test:e2e`

## Local security and infrastructure review from dd529d3

The owner requested inspection before commits or pushes. All changes remain local drafts, including integration checks. Independent engineering review and owner acceptance are separate gates. No deployment or real transactions.

### Shared file reservations

| Phase | Assigned responsibility | Flyway slot if needed |
|---|---|---|
| 01 | Identity and recovery | V24 |
| 02 | Permissions and staff lifecycle | V25 |
| 03 | Restricted database operations | V26 |
| 04 | Payment integrity and correction review | V27 |
| 05 | Financial journal and reconciliation | V28 |
| 06 | Session lifecycle | V29 |
| 07 | Privacy and guardian operations | V30 |
| 08 | Monitoring and incidents | V31 |
| 09 | Backup and recovery | V32 |
| 10 | Production infrastructure | V33 |
| 11 | Performance and reliability | V34 |
| 12 | Release governance | V35 |

Coordinator owns shared application defaults for disabling fixture accounts outside development, shared UI composition, regression execution and evidence. No package or dependency changes without coordination. Unused migration numbers remain vacant.

### Handoff for owner inspection

Twelve specialist assignments were run in batches. The lead's decision and scope are recorded in [LEAD-REVIEW.md](LEAD-REVIEW.md). Use [INSPECTION.md](INSPECTION.md) for the synthetic walkthrough. Migrations shipped in this working draft are V24–V28, V30, V31 and V34. Phases 06, 09, 10 and 12 needed no new schema version.

The coordinator verified 457 backend tests with zero skips, a matching backend test inventory, 58 frontend tests, lint, a production frontend build, 10 selected browser workflows using mock APIs and two browser sign-ins against the development backend. Both readiness and liveness returned HTTP 200. The encrypted local drill used V31. The final V34 migration adds a receipt query index. Compose checks and simulated container failures passed. A live container rollout and off-site restore remain untested.

No changes have been staged, committed or pushed for this review.
