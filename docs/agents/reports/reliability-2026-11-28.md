# Reliability Specialist Report — `REL-01` (2026-11-28)

**Branch:** `agent/reliability/perf-baseline` (branched off `phase12-step1`)  
**Recommended Status:** `READY-FOR-REVIEW`

---

## 1. Summary

Completed the reliability, capacity, and performance baseline audit (`REL-01`) sized against the Step 1 target production scale (**30+ schools, ~1,000+ students/school = 30,000+ students, ~500+ concurrent parents hitting checkout at monthly fee deadline**):

1. **Built executable load-test suite in `perf/`:**
   - `perf/run_baseline.py`: zero-dependency Python 3 load & latency runner (keep-alive `http.client` connections, configurable concurrency/RPS/duration, `public`, `health`, `client-config`, `auth-read`, and `deadline-500` modes, per-endpoint `req/s`, `p50`/`p95`/`p99`, HTTP `429` tracking, optional JSON output).
   - `perf/k6-baseline.js`: `k6` script with `smoke`, `deadline-500` (ramping to 500 VUs), and `admin-reads` scenarios + SLA thresholds.
   - `perf/README.md`: execution guide and 500-concurrent-parent capacity math.
2. **Executed bounded live smoke benchmarks against `http://localhost:8080`:**
   - `GET /api/health` (30 concurrent workers, 10s): **1,614.27 req/s**, **0.0% errors**, **p50 = 14.14 ms**, **p95 = 46.90 ms**, **p99 = 82.07 ms**.
   - `GET /api/reference/client-config` (10 concurrent workers, 5s, capped at 15 req/s to stay inside single-IP bucket): **17.79 req/s**, **0.0% errors**, **p50 = 6.95 ms**, **p95 = 40.26 ms**, **p99 = 46.06 ms**.
   - Mixed `public` burst (20 concurrent workers, 10s, unthrottled): empirically exposed `RateLimitFilter` throttling `client-config`, `regions`, and `calendar-info` with HTTP `429` once the single-IP `100 req/min` bucket exhausted (whereas `/api/health` is exempted and served **451.93 req/s** at **0.0% error**).
3. **Hardened Reliability-owned Java runtime configs (without touching shared files):**
   - Added `SchedulerConfig.java` (`ThreadPoolTaskScheduler`, `poolSize=4`) so 11 `@Scheduled` cron jobs no longer serialize behind Spring Boot's single default scheduler thread (`checkOverdueSubscriptions` and `checkExpiringSubscriptions` both fire at `06:00 UTC`).
   - Hardened `AsyncConfig.java`: increased `queueCapacity` from `100` to `500` (matching 500 concurrent parents generating `@Async` audit logs), added `CallerRunsPolicy` backpressure, graceful shutdown (`30s`), and `AsyncUncaughtExceptionHandler` logging.
   - Fixed a HikariCP `Connection` leak in `AdvisoryLockService.tryLock(long)` when `setAutoCommit(true)` or `PreparedStatement` throws before closing `conn`.
4. **Identified critical production bottlenecks & prepared Shared-File Serialization requests (below)** for HikariCP sizing (`maximum-pool-size=3` default/staging, `=10` prod), `open-in-view=true`, Caffeine cache sizing/keys, N+1/full-table-scan queries (`DashboardService`, `ParentService`, `ChargeQueryService`, `PendingPaymentExpiryService`, `ReconciliationService`), and missing PostgreSQL indexes.

---

## 2. Files Changed

| File | Change Type | Purpose |
|---|---|---|
| `perf/README.md` | Added | Load-test usage guide & 500-concurrent-parent HikariCP sizing math |
| `perf/k6-baseline.js` | Added | Executable `k6` load script (`smoke`, `deadline-500`, `admin-reads`) |
| `perf/run_baseline.py` | Added | Zero-dependency Python 3 load & percentile benchmark runner |
| `backend/src/main/java/com/schoolpay/config/SchedulerConfig.java` | Added | Multi-threaded `ThreadPoolTaskScheduler` (`poolSize=4`) + graceful shutdown |
| `backend/src/main/java/com/schoolpay/config/AsyncConfig.java` | Modified | `queueCapacity=500`, `CallerRunsPolicy`, graceful shutdown, `AsyncUncaughtExceptionHandler` |
| `backend/src/main/java/com/schoolpay/service/AdvisoryLockService.java` | Modified | Close JDBC `Connection` on exception in `tryLock(long)` to prevent pool exhaustion |
| `docs/agents/reports/reliability-2026-11-28.md` | Added | This reliability audit, benchmark evidence, and serialization requests |

*Note: Zero shared files (`application*.properties`, `pom.xml`, `db/migration/V*`) were modified directly.*

---

## 3. Evidence

### 3.1 Backend Test Suite (After Final Java Edits)
Command:
```bash
cd backend && ./mvnw test -q
```
Surefire XML summary (`backend/target/surefire-reports/TEST-*.xml`):
```text
Surefire suites=66 tests=333 failures=0 errors=0 skipped=0
```
Exit code: `0`.

### 3.2 Live Smoke Benchmarks (`http://localhost:8080`)

#### Run A — `GET /api/health` (30 concurrent workers, 10s, unthrottled)
Command:
```bash
python3 perf/run_baseline.py --base-url http://localhost:8080 --mode health --concurrency 30 --duration 10
```
Verbatim output:
```text
=== SchoolPay Load Baseline (health) ===
Target: http://localhost:8080 | Concurrency: 30 | Duration: 10.0s | Target RPS: unthrottled
Total: 16165 reqs | 1614.27 req/s | 2xx: 16165 | 429: 0 | 4xx: 0 | 5xx: 0 | NetErr: 0 | Error%: 0.0%
Latency (ms): min=1.11 mean=18.46 p50=14.14 p95=46.9 p99=82.07 max=183.42

| Endpoint | Reqs | req/s | 2xx | 429 | Err% | p50 (ms) | p95 (ms) | p99 (ms) | max (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `GET /api/health` | 16165 | 1614.27 | 16165 | 0 | 0.0% | 14.14 | 46.9 | 82.07 | 183.42 |
```

#### Run B — `GET /api/reference/client-config` (10 concurrent workers, 5s, capped at 15 req/s)
Command:
```bash
python3 perf/run_baseline.py --base-url http://localhost:8080 --mode client-config --concurrency 10 --duration 5 --rps 15
```
Verbatim output:
```text
=== SchoolPay Load Baseline (client-config) ===
Target: http://localhost:8080 | Concurrency: 10 | Duration: 5.0s | Target RPS: 15.0
Total: 89 reqs | 17.79 req/s | 2xx: 89 | 429: 0 | 4xx: 0 | 5xx: 0 | NetErr: 0 | Error%: 0.0%
Latency (ms): min=2.3 mean=10.75 p50=6.95 p95=40.26 p99=46.06 max=49.6

| Endpoint | Reqs | req/s | 2xx | 429 | Err% | p50 (ms) | p95 (ms) | p99 (ms) | max (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `GET /api/reference/client-config` | 89 | 17.79 | 89 | 0 | 0.0% | 6.95 | 40.26 | 46.06 | 49.6 |
```

#### Run C — Mixed `public` burst (20 concurrent workers, 10s, unthrottled)
Command:
```bash
python3 perf/run_baseline.py --base-url http://localhost:8080 --mode public --concurrency 20 --duration 10
```
Verbatim output:
```text
=== SchoolPay Load Baseline (public) ===
Target: http://localhost:8080 | Concurrency: 20 | Duration: 10.0s | Target RPS: unthrottled
Total: 15208 reqs | 1518.2 req/s | 2xx: 4528 | 429: 10680 | 4xx: 0 | 5xx: 0 | NetErr: 0 | Error%: 70.23%
Latency (ms): min=1.01 mean=13.08 p50=10.14 p95=29.8 p99=43.94 max=591.61

| Endpoint | Reqs | req/s | 2xx | 429 | Err% | p50 (ms) | p95 (ms) | p99 (ms) | max (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `GET /api/health` | 4527 | 451.93 | 4527 | 0 | 0.0% | 11.96 | 32.05 | 45.36 | 591.61 |
| `GET /api/reference/client-config` | 4520 | 451.23 | 0 | 4520 | 100.0% | 9.47 | 28.33 | 44.21 | 575.33 |
| `GET /api/reference/calendar-info` | 3100 | 309.47 | 1 | 3099 | 99.97% | 9.33 | 28.23 | 43.9 | 576.34 |
| `GET /api/reference/regions` | 3061 | 305.58 | 0 | 3061 | 100.0% | 9.52 | 29.01 | 41.74 | 565.7 |
```
*Interpretation:* `RateLimitFilter` skips `/api/health` (`RateLimitFilter.java:37`) so health returned 100% `200 OK`, whereas `/api/reference/*` hit the single-IP `100 req/min` bucket (`rate-limit.api.requests=100` in `application.properties:60`) left nearly empty by Run B.

---

## 4. Detailed Performance & Reliability Audit Findings (500-Parent Target Scale)

### 4.1 HikariCP Sizing vs Async, Scheduler, and OSIV
- **Current state:**
  - `application.properties:5`: `spring.datasource.hikari.maximum-pool-size=3`, `minimum-idle=1`, `connection-timeout=30000`.
  - `application-staging.properties`: inherits `maximum-pool-size=3` (no override!).
  - `application-prod.properties:30-34`: `maximum-pool-size=10`, `minimum-idle=2`, `connection-timeout=30000`.
  - `AsyncConfig`: `maxPoolSize=20` (`AuditLogService.log` and `CsvImportService.processImportAsync`).
  - `AdvisoryLockService.tryLock(long)`: holds 1 physical connection in `heldLocks` for the entire duration of `LateFeeService.runDailyLateFeeJob()`, `PreDueReminderService.runDailyPreDueReminderJob()`, and `ChargeService.runMonthlyChargeGeneration()`.
  - `spring.jpa.open-in-view`: not disabled, so Spring Boot defaults to `true`, holding a DB connection checked out across JSON serialization.
- **500-concurrent-parent impact:**
  - Under `maximum-pool-size=3` (default/staging), 1 held advisory-lock connection leaves only **2 connections** for 500 concurrent parents + 20 async threads -> immediate 30s queue stalls and `SQLTransientConnectionException`.
  - Under `maximum-pool-size=10` (prod), with 500 concurrent parents hitting `/api/parent/dashboard`, `/api/parent/students/{id}/fee-status`, `/api/payments/initiate`, and `@Async` `AuditLogService` writes (plus `open-in-view=true`), 10 connections saturate quickly during DB/gateway bursts.
  - **Recommended sizing:** `maximum-pool-size=25` (or `20–30` aligned with Postgres/Supabase session-pooler limit), `minimum-idle=5`, `connection-timeout=5000` (fail fast in 5s rather than piling up threads for 30s), `leak-detection-threshold=10000`, and `spring.jpa.open-in-view=false`.

### 4.2 Caffeine Cache Audit
- **Current state (`application.properties:110-112`):**
  - `spring.cache.caffeine.spec=maximumSize=500,expireAfterWrite=5m,recordStats`
  - 7 caches: `fee-types`, `school-branding`, `ethiopia-regions`, `active-fee-types`, `school-info`, `dashboard-stats`, `notification-count`.
- **Findings:**
  1. `DashboardService.getDashboardStats(Long schoolId, Integer month, Integer year)` (`DashboardService.java:129-132`) is annotated `@Cacheable(value = "dashboard-stats", key = "#schoolId + '::' + #month + '::' + #year")`, ignores `month` and `year`, and self-invokes `getDashboardStats(schoolId)` (bypassing `@Cacheable` on `key = "#schoolId"`).
  2. `DashboardService.evictDashboardCache(Long schoolId)` (`DashboardService.java:139-142`) uses `allEntries = true`, evicting all 30+ schools' cached dashboards whenever any single school records a payment.
  3. Static `ethiopia-regions` expires every 5m unnecessarily; `dashboard-stats` `maximumSize=500` can churn if multiple `(schoolId, month, year)` keys accumulate across 30+ schools.
  4. `ReferenceController.getClientConfig()` is uncached (currently cheap in-memory `@Value` read, so fine, though `RateLimitFilter` blocks it under shared-IP load).

### 4.3 N+1 Queries, Full-Table Scans, and Missing Indexes (30,000+ Students Scale)
1. **Full-table / full-school-history scans:**
   - `DashboardService.getDashboardStats(Long schoolId)` (`DashboardService.java:34-44`): Calls `studentRepository.findBySchoolId(schoolId)` (1,000+ students/school) and `paymentRepository.findBySchoolId(schoolId)` (all historical payments for the school!) into Java heap, then accesses lazy `p.getStudent().getFullName()` and `p.getFeeType().getName()` for recent 5 payments. *(Left untouched in this task because `DashboardServiceTest.java` mocks `findBySchoolId`; recommended for coordinated refactor + test update.)*
   - `PendingPaymentExpiryService.expirePendingPaymentsOlderThan` (`PendingPaymentExpiryService.java:43-47`): Calls `paymentRepository.findAll()` every 5 minutes, loading the entire `payments` table across all 30+ schools!
   - `ReconciliationService.executeReconciliation` (`ReconciliationService.java:51-56`): Calls `paymentRepository.findAll()` inside `@Transactional`, holding a DB connection open across synchronous `adapter.queryStatus(...)` HTTP calls.
   - `SubscriptionService.java` (`lines 229, 241, 319, 340`) & `AdminController.getActiveStudentsBySchool()` (`AdminController.java:108-113`): unpaginated `findAll()` / `findBySchoolIdAndIsActiveTrue(schoolId)`.
2. **N+1 queries on parent portal (hot path for 500 concurrent parents):**
   - `ParentService.getParentDashboard` (`ParentService.java:58-65`) loops per child calling `ChargeQueryService.getParentStudentSummary` (`ChargeQueryService.java:199-245`), which per child queries `feeTypeRepository.findBySchoolIdAndIsActiveTrue`, `studentChargeRepository.findBySchoolIdAndStudentIdAndMonthAndYear`, `paymentRepository.findByStudentId` (all historical payments!), and lazy `student.getSchool().getName()`.
   - `ParentService.getParentProfile` (`ParentService.java:219-222`) loops over all children calling `paymentRepository.findByStudentId(s.getId())` just to sum `amount` and count `PAID` rows.
   - `StudentService.mapToResponse` (`StudentService.java:442-443`) accesses `student.getSchool().getName()` (`FetchType.LAZY` on `Student.school`) without `JOIN FETCH` / `@EntityGraph` on `StudentRepository.findBySchoolIdAndIsActiveTrue` and `searchActiveStudents`.
3. **Missing PostgreSQL indexes (for `V15__reliability_indexes.sql`):**
   - `payments(status, created_at)` (for 5-min expiry & 3-day reconciliation queries once `findAll()` is replaced)
   - `payments(school_id, payment_year, status)` (analytics queries filter on `school_id + payment_year + status` without `payment_month`, so `V2`'s `(school_id, payment_month, payment_year)` prefix is suboptimal)
   - `payments(payment_year, status)` (`getSystemMonthlyTotals`)
   - `payments(school_id, paid_at DESC)` (`findBySchoolIdOrderByPaidAtDesc`)
   - `students(parent_id, is_active)` (`findByParentIdAndIsActiveTrue`)
   - `student_charges(school_id, status, due_date)` (`findPotentiallyOverdueCharges` and `findChargesDueForReminder`)
   - `audit_logs(logged_at DESC)`, `audit_logs(school_id, resource_type, resource_id)`, `audit_logs(actor_phone, logged_at DESC)` (`AuditLogRepository` queries)

---

## 5. Shared-File Serialization Requests (For Lead `BOARD.md` Section 2)

Per `docs/agents/RULES.md`, these shared files were NOT edited directly and are queued for Lead serialization:

1. **REQ-REL-01 — `backend/src/main/resources/application.properties`, `application-staging.properties`, `application-prod.properties`:**
   - **Staging & Prod HikariCP:** Set `spring.datasource.hikari.maximum-pool-size=15` (staging) and `maximum-pool-size=25`, `minimum-idle=5`, `connection-timeout=5000`, `leak-detection-threshold=10000` (prod). Raise base default `maximum-pool-size` from `3` to `10`.
   - **OSIV & SQL logging:** Set `spring.jpa.open-in-view=false` in `application.properties` (verify no lazy-loading regressions in controllers/tests) and keep `spring.jpa.show-sql=false` in `application.properties` (only `true` in `application-dev.properties`).
   - **Caffeine cache size:** Increase `spring.cache.caffeine.spec=maximumSize=2000,expireAfterWrite=5m,recordStats` (or move to per-cache `CaffeineCacheManager` config).
   - **Rate limit for shared NAT/CGNAT:** Review `rate-limit.api.requests=100` (consider `300 req/min` or exempting `GET /api/reference/client-config` from `RateLimitFilter` / using a separate higher bucket, aligned with `SEC-01`).
2. **REQ-REL-02 — New Flyway migration `backend/src/main/resources/db/migration/V15__reliability_indexes.sql` (exact version after Lead assigns next `V*` number):**
   ```sql
   CREATE INDEX IF NOT EXISTS idx_payments_status_created ON payments(status, created_at);
   CREATE INDEX IF NOT EXISTS idx_payments_school_year_status ON payments(school_id, payment_year, status);
   CREATE INDEX IF NOT EXISTS idx_payments_year_status ON payments(payment_year, status);
   CREATE INDEX IF NOT EXISTS idx_payments_school_paid_at ON payments(school_id, paid_at DESC);
   CREATE INDEX IF NOT EXISTS idx_students_parent_active ON students(parent_id, is_active);
   CREATE INDEX IF NOT EXISTS idx_student_charges_school_status_due ON student_charges(school_id, status, due_date);
   CREATE INDEX IF NOT EXISTS idx_audit_logs_logged_at ON audit_logs(logged_at DESC);
   CREATE INDEX IF NOT EXISTS idx_audit_logs_school_resource ON audit_logs(school_id, resource_type, resource_id);
   CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_logged ON audit_logs(actor_phone, logged_at DESC);
   ```

---

## 6. Not Done

- **500-VU live load execution & authenticated `auth-read` / `deadline-500` run:** Not executed against local dev `:8080` because:
  1. `k6` is not installed on this host (`which k6` returned exit 1).
  2. Running 500 concurrent workers against local dev with `hikari.maximum-pool-size=3` and without staging credentials would intentionally exhaust/overload the shared local dev server.
- **Refactoring `DashboardService`, `ParentService`, `PendingPaymentExpiryService`, `ReconciliationService`:** Documented above rather than edited here because `DashboardServiceTest` mocks `findBySchoolId` and `PendingPaymentExpiryService`/`ReconciliationService` sit on payment-state transitions (`PAY-01` boundary / QA test coordination).

---

## 7. Risks

- **Pool exhaustion at monthly deadline:** Until `REQ-REL-01` increases `hikari.maximum-pool-size` in `application-prod.properties` (from `10` to `25`) and `application-staging.properties` (from `3` to `15`), 500 concurrent parents will experience `connection-timeout` stalls, especially when `AdvisoryLockService.tryLock()` holds a connection or `open-in-view=true` holds connections during JSON serialization.
- **Shared-IP `429` lockouts:** Parents behind shared mobile CGNAT or school Wi-Fi hitting `/api/reference/client-config` and `/api/parent/*` share a `100 req/min` IP bucket in `RateLimitFilter`.
- **Advisory lock fail-open:** `AdvisoryLockService.tryLock` and `tryXactLock` return `true` on SQL exceptions, meaning two replicas could run the same billing/late-fee cron job concurrently during transient DB errors.
- **OOM / latency on `PendingPaymentExpiryService` and `DashboardService`:** As `payments` grows to 300k+ rows/year (30,000 students × 10+ months), `paymentRepository.findAll()` every 5 minutes and `findBySchoolId()` per dashboard miss will cause severe GC pauses and latency spikes.

---

## 8. Questions for Human

1. **Database connection budget:** What PostgreSQL / Supabase tier and `max_connections` (or session-pooler limit) will production run on, so we can confirm `hikari.maximum-pool-size=25` per backend replica fits within total DB connection limits?
2. **Multi-replica deployment:** Will production run >1 backend instance behind a load balancer? If yes, `RateLimitFilter`'s in-memory `Bucket4j` maps and Caffeine caches are per-instance, and `AdvisoryLockService` fail-open behavior should be reviewed.
3. **Shared-IP rate limit:** Should `GET /api/reference/client-config` be exempted in `RateLimitFilter` (like `/api/health`) or given a higher threshold (e.g. `300 req/min`) to prevent false `429` errors for parents behind Ethiopian mobile CGNAT?
