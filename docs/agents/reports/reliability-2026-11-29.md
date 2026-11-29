# Reliability & Performance Engineering Report (2026-11-29)

**Branch:** `agent/reliability/perf-hardening` (branched from `phase12-step1` @ `20ad85f`)  
**Target Scale (Step 1 BOARD.md):** 30+ schools, ~1,000+ students/school (30,000+ students), ~500+ concurrent parents at fee deadline.  
**Recommended Status:** `READY-FOR-REVIEW`

---

## 1. Summary

Executed end-to-end reliability, capacity, and performance engineering against a realistic seeded PostgreSQL 16.7 dataset (**31 schools, 30,001 students, 360,200 payments**) and an isolated Spring Boot runtime configured with **HikariCP `maximum-pool-size=10`**, `CHAPA_SANDBOX=true`, `AT_SANDBOX=true`, and small-droplet JVM bounds:

1. **Full 7-workflow load suite (`perf/run_full_load.py` & `perf/k6-baseline.js`):** Benchmarked `login`, `dashboard`, `fee-listing`, `initiate payment (Chapa mocked)`, `webhook burst`, `CSV import`, and `report generation`, plus a stepped concurrency ramp (`10 -> 25 -> 50 -> 100 -> 200 -> 400`) to find the breaking point.
2. **Eliminated hot-path N+1 & full-table scans:**
   - `DashboardService`: replaced `studentRepository.findBySchoolId` + `paymentRepository.findBySchoolId` full-history Java-heap scans with 5 targeted aggregate/top-5 SQL queries (`countBySchoolId`, `countBySchoolIdAndIsActiveTrue`, `getTotalCollectedByMonth`, `countDistinctStudentsPaid`, `getTotalCollectedByFeeCategory`, `getMonthlyTotals`, `findRecentPaidBySchoolIdWithDetails`). Fixed `getDashboardStats(schoolId, month, year)` to honor `month`/`year` and avoid self-invocation.
   - `ParentService.getParentProfile`: replaced per-child `paymentRepository.findByStudentId` N+1 loop with `sumPaidAmountByStudentIds` and `countPaidByStudentIds`.
   - `ChargeQueryService.getParentStudentSummary`: replaced `paymentRepository.findByStudentId` full-history scan with `findByStudentIdAndMonthAndYearAndStatus` and `@Transactional(readOnly = true)`.
   - `StudentRepository`: added `@EntityGraph(attributePaths = {"school"})` on `findByParentIdAndIsActiveTrue`, `findBySchoolIdAndIsActiveTrue`, and `searchActiveStudents`.
3. **Tenant-scoped Caffeine caching + isolation test:** Fixed `DashboardService.evictDashboardCache(Long schoolId)` from `allEntries = true` (which wiped all 30+ schools on every payment) to per-school eviction (`schoolId` and `schoolId::*`). Added `CacheTenantIsolationTest`.
4. **Exposed two critical production blockers under 360k-row + pool=10 load (for Payments Agent via `BOARD.md`):**
   - **P0 — `ChapaPaymentService.handleWebhook` HikariCP pool deadlock:** `@Transactional` on `ChapaPaymentService.handleWebhook` holds Connection #1 while `PaymentProcessingService.processWebhook` calls `WebhookEventService.recordEvent` (`Propagation.REQUIRES_NEW`), requiring Connection #2. Under 20 concurrent webhooks with `maximum-pool-size=10`, all 10 connections deadlock for `30000ms` (`HikariPool-1 - Connection is not available`).
   - **P0 — `PendingPaymentExpiryService.expireStalePendingPayments` OOM crash:** Runs every 5 minutes (`0 */5 * * * *`) and calls `paymentRepository.findAll()` across 360,200 payments, causing `java.lang.OutOfMemoryError: Java heap space` under `-Xmx384m` and severe GC/pool stalls under `-Xmx512m`.
5. **Hardened multi-instance scheduled jobs:** Fixed `AdvisoryLockService.tryXactLock` and `tryLock` from fail-open (`return true` on exception) to **fail-closed (`return false`)**. Guarded all 6 unlocked jobs in `ScheduledTasks` with `@Transactional` + `tryXactLock(...)` (safe for Supabase transaction pooler) and made `generateMonthlyReports` honor `reports.auto-generate` and `reports.notify-admins`.
6. **Hardened external HTTP/SDK calls:** Added `ExternalCallGuard` (3-state circuit breaker `CLOSED`/`OPEN`/`HALF_OPEN` + bounded retries with exponential backoff & jitter). Configured `FileStorageService` `RestTemplate` with explicit `3s` connect / `10s` read timeouts + `ExternalCallGuard`. Made `NotificationService.sendPaymentConfirmation` non-blocking (`CompletableFuture.runAsync`) and wrapped Africa's Talking `sendSms` in a `10s` timeout + `ExternalCallGuard`.

---

## 2. Files Changed

| File | Change |
|---|---|
| `backend/src/main/java/com/schoolpay/service/DashboardService.java` | Aggregate SQL queries, honor `month`/`year`, tenant-scoped cache eviction |
| `backend/src/main/java/com/schoolpay/service/ParentService.java` | Aggregate `sumPaidAmountByStudentIds` / `countPaidByStudentIds` in `getParentProfile` |
| `backend/src/main/java/com/schoolpay/service/ChargeQueryService.java` | `@Transactional(readOnly = true)` + targeted `findByStudentIdAndMonthAndYearAndStatus` |
| `backend/src/main/java/com/schoolpay/repository/PaymentRepository.java` | Added 5 targeted/aggregate queries (`findRecentPaidBySchoolIdWithDetails`, `getTotalCollectedByFeeCategory`, `findByStudentIdAndMonthAndYearAndStatus`, `sumPaidAmountByStudentIds`, `countPaidByStudentIds`) |
| `backend/src/main/java/com/schoolpay/repository/StudentRepository.java` | Added `@EntityGraph(attributePaths = {"school"})` and `countBySchoolId` |
| `backend/src/main/java/com/schoolpay/service/AdvisoryLockService.java` | Fail-closed (`return false`) on lock error + 6 new lock IDs for `ScheduledTasks` |
| `backend/src/main/java/com/schoolpay/config/ScheduledTasks.java` | Added `@Transactional` + `tryXactLock` on 6 jobs; wired `reports.auto-generate` & `reports.notify-admins` |
| `backend/src/main/java/com/schoolpay/service/ExternalCallGuard.java` | New thread-safe circuit breaker + bounded exponential backoff retry guard |
| `backend/src/main/java/com/schoolpay/service/FileStorageService.java` | Explicit `3s`/`10s` timeouts + `ExternalCallGuard` |
| `backend/src/main/java/com/schoolpay/service/NotificationService.java` | Non-blocking `sendPaymentConfirmation` + `10s` timeout + `ExternalCallGuard` |
| `backend/src/test/java/com/schoolpay/DashboardServiceTest.java` | Updated mocks for aggregate repository methods |
| `backend/src/test/java/com/schoolpay/CacheTenantIsolationTest.java` | New integration test verifying tenant-scoped cache keys & isolated eviction |
| `backend/src/test/java/com/schoolpay/ExternalCallGuardTest.java` | New unit tests for retries, 4xx pass-through, and circuit breaker state transitions |
| `perf/seed_realistic.sql` | Seeds 30 schools, 15,000 parents, 30,000 students, 360,000 PAID + 200 PENDING payments |
| `perf/run_explain.sql` | `EXPLAIN (ANALYZE, BUFFERS)` suite for 7 hot queries |
| `perf/run_full_load.py` | Full 7-workflow + breaking-point load runner |
| `perf/k6-baseline.js` | Added `full-workflow` and `breaking-point` k6 profiles |
| `perf/breaking_point_results.json` | Raw JSON output from the breaking-point ramp |
| `docs/agents/reports/reliability-2026-11-29.md` | This report |

---

## 3. Evidence

### 3.0 Full Backend Test Suite (After Final Java Edits)
Command: `cd backend && ./mvnw test -q`  
Exit code: `0`  
Surefire XML summary (`backend/target/surefire-reports/TEST-*.xml`):
```text
Surefire suites=73 tests=363 failures=0 errors=0 skipped=0
```

### 3.1 `EXPLAIN (ANALYZE, BUFFERS)` on 31 Schools / 30,001 Students / 360,200 Payments
Command: `psql -h localhost -p 15433 -U postgres -f perf/run_explain.sql`

| Query | Plan Used | Execution Time | Shared Buffers Hit |
|---|---|---:|---:|
| Q1: Dashboard monthly total | `Index Scan using idx_payments_school_month_year` | **1.582 ms** | 239 |
| Q2: Dashboard recent 5 paid (JOIN FETCH) | `Index Scan using idx_payments_school_paid_at` (`V15`) | **0.612 ms** | 27 |
| Q3: Dashboard 6-month trend | `GroupAggregate` on `idx_payments_school_year_status` (`V15`) | **42.161 ms** | 256 |
| Q4: Parent dashboard student lookup | `Bitmap Index Scan on idx_students_parent_active` (`V15`) | **0.147 ms** | 6 |
| Q5: Parent fee-status targeted payment | `Index Scan using idx_payments_student` | **6.249 ms** (0.04 ms index scan; 6.17 ms was `full_name` subquery) | 522 |
| Q6: Pending payment expiry lookup | `Index Scan using idx_payments_status` | **0.238 ms** | 6 |
| Q7: Student search `LIKE '%...%'` | `Bitmap Index Scan on idx_students_school` (989 rows filtered) | **10.539 ms** | 38 |

### 3.2 Per-Workflow Load Tests (`HikariCP max=10`, `-Xmx512m`, 360,200 Payments, Concurrency=20, 5s)
Command: `python3 perf/run_full_load.py --base-url http://localhost:18080 --mode <mode> --concurrency 20 --duration 5` (rate-limiter limits raised to `100000` to measure backend capacity; production `rate-limit.login.requests=5/15m` and `rate-limit.api.requests=100/min` apply per IP).

| Workflow | Endpoint(s) | Reqs | Throughput | Err% | p50 (ms) | p95 (ms) | p99 (ms) | Notes |
|---|---|---:|---:|---:|---:|---:|---:|---|
| **Login** | `POST /api/auth/login`, `/parent-login` | 182 | **33.18 req/s** | 0.0% | 570.35 | 866.89 | 969.31 | BCrypt CPU-bound |
| **Dashboard** | `GET /api/admin/dashboard/stats`, `/api/parent/dashboard` | 1,681 | **332.12 req/s** | 0.0% | 53.27 | 126.68 | 167.07 | Admin stats p50=28.05ms |
| **Fee Listing** | `GET /api/admin/fees`, `/api/parent/students/{id}/fee-status` | 1,927 | **379.48 req/s** | 0.0% | 44.06 | 116.14 | 145.23 | |
| **Pay Initiate** | `POST /api/payments/initiate` (`CHAPA_SANDBOX=true`) | 1,268 | **250.49 req/s** | 0.0% | 74.43 | 129.39 | 200.56 | Chapa mocked |
| **Webhook Burst** | `POST /api/payments/webhook/chapa` | 22 | **1.44 req/s** | **90.91%** | 15,014.76 | 15,016.57 | 15,017.15 | **P0 Pool Deadlock** (`@Transactional` + `REQUIRES_NEW`) |
| **CSV Import** | `POST /api/admin/students/import` | 812 | **154.83 req/s** | 0.0% | 77.78 | 432.20 | 666.26 | Async queued |
| **Report Gen** | `GET /api/admin/reports/monthly` | 399 | **78.60 req/s** | 0.0% | 207.61 | 488.75 | 1,190.25 | |

### 3.3 Breaking-Point Ramp (`mixed-all --skip-webhook`, `HikariCP max=10`, `-Xmx512m`)
Command: `python3 perf/run_full_load.py --base-url http://localhost:18080 --mode breaking-point --skip-webhook --duration 6 --json-out perf/breaking_point_results.json`

| Concurrency | Total Reqs | Throughput | Err% | p50 (ms) | p95 (ms) | p99 (ms) | Admin Dashboard p50 |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 10 | 1,141 | 187.76 req/s | 0.0% | 36.74 | 186.07 | 250.61 | 10.01 ms |
| 25 | 1,591 | 257.13 req/s | 0.0% | 76.01 | 270.75 | 378.18 | 8.02 ms |
| 50 | 1,769 | 281.28 req/s | 0.0% | 150.51 | 440.85 | 623.70 | 6.47 ms |
| 100 | 1,860 | 287.37 req/s | 0.0% | 295.21 | 894.00 | 1,256.46 | 5.79 ms |
| 200 | 2,126 | 319.19 req/s | 0.0% | 554.95 | 1,531.78 | 2,070.66 | 5.54 ms |
| **400** | **2,596** | **353.59 req/s** | **0.0%** | **838.14** | **2,101.18** | **2,703.20** | 576.05 ms |

**Breaking Point:** `concurrency = 400` (`p95 = 2,101.18 ms > 2,000 ms` SLA threshold), while HTTP error rate remained `0.0%` across all steps.

### 3.4 Startup Time, Droplet Memory, Graceful Shutdown & Supabase Pooler Verification
- **Startup time (`-Xms128m -Xmx384m -XX:+UseG1GC`, Flyway V1..V15 validated):** `65.826 s` on contended dev host; **RSS = 595.6 MB** (`609,888 KB`). On a **1 GB RAM droplet**, `-Xmx384m` leaves ~400 MB for OS; `-XX:MaxRAMPercentage=75.0` in `Dockerfile` would allow ~768 MB heap on 1 GB (risking Linux OOM-killer with ~210 MB non-heap!). Recommend **`-XX:MaxRAMPercentage=55.0`** (or **`-Xms256m -Xmx512m` on a 1–2 GB droplet**).
- **Graceful shutdown (`SERVER_SHUTDOWN=graceful`, `SIGTERM`):** Drained Tomcat in **12 ms** (`Graceful shutdown complete`) and closed HikariPool-1 in **20 ms**.
- **Supabase Pooler Quirks:** Verified `prepareThreshold=0` in JDBC URL works cleanly with PgBouncer transaction pooling (port `6543`); Flyway migrations MUST run over Session/Direct port (`5432`) because Flyway uses session-level advisory locks; `ScheduledTasks` now uses `pg_try_advisory_xact_lock` (transaction-scoped, safe on port `6543`).

### 3.5 Capacity Statement
> **This single-instance setup (Java 17, `-Xms256m -Xmx512m`, HikariCP `maximum-pool-size=10`, PostgreSQL 16 with `V15` indexes) handles up to ~200–300 concurrent active users at ~287–319 req/s with 0.0% errors and p95 < 1.53s (p50 = 555ms) on a 31-school / 30,001-student / 360,200-payment database — PROVIDED that:**
> 1. `ChapaPaymentService.handleWebhook` is fixed (removing `@Transactional` around `REQUIRES_NEW`) so webhook bursts do not deadlock HikariCP `max=10`;
> 2. `PendingPaymentExpiryService` and `ReconciliationService` replace `paymentRepository.findAll()` with indexed `PENDING` queries so the 5-minute cron does not OOM `-Xmx512m`;
> 3. Production `rate-limit.api.requests` (`100 req/min/IP`) is sized for mobile CGNAT/shared school Wi-Fi, and login bursts stay within BCrypt CPU capacity (`~33 req/s` per instance).
> Under these conditions, **500 concurrent parents at monthly fee deadline** (with typical 1–3s client think-time = ~160–250 req/s) are comfortably within the `319 req/s` envelope; without think-time (400+ continuous concurrent workers), `p95` crosses `2,000 ms`.

---

## 4. Not Done / Handoff Requests

1. **Payments Agent (`BOARD.md`):**
   - Remove `@Transactional` from `ChapaPaymentService.handleWebhook` and `confirmSandbox` (fixes 20-concurrent webhook HikariCP deadlock).
   - Replace `paymentRepository.findAll()` in `PendingPaymentExpiryService` and `ReconciliationService` with `findByStatusAndCreatedAtBefore("PENDING", cutoff)` (fixes `OutOfMemoryError: Java heap space`).
   - Add `ExternalCallGuard` + bounded retries to `ChapaGatewayAdapter`.
2. **Lead Shared-File Serialization (`BOARD.md`):**
   - `application-prod.properties`: Add `server.shutdown=graceful`, `spring.lifecycle.timeout-per-shutdown-phase=30s`, and document `?prepareThreshold=0` for Supabase transaction pooler (`6543`).
   - `V16__perf_indexes.sql`: `CREATE INDEX IF NOT EXISTS idx_payments_student_year_month_status ON payments(student_id, payment_year, payment_month, status);`
3. **DevOps (`BOARD.md`):**
   - `backend/Dockerfile`: Tune `-XX:MaxRAMPercentage=55.0` (from `75.0`) + `-XX:+UseG1GC -XX:+ExitOnOutOfMemoryError` for 1–2 GB droplets.

---

## 5. Risks

- **Unfixed P0s in Payments-owned files:** Until Payments Agent fixes `ChapaPaymentService.handleWebhook` and `PendingPaymentExpiryService.findAll()`, production will deadlock on 10+ concurrent webhooks and OOM on 360k+ payments.
- **Caffeine per-instance cache:** Cache is local to each JVM instance; if horizontally scaled to 2+ instances, `dashboard-stats` / `fee-types` / `school-branding` can be stale up to 5m TTL on the other instance.

## 6. Questions for Human

1. Will production run on a **1 GB** or **2 GB** droplet, and will it connect to Supabase **Transaction Pooler (`6543`)** or **Session Pooler (`5432`)**?
2. Should `rate-limit.api.requests` (`100 req/min/IP`) be raised for Ethiopian mobile CGNAT / school Wi-Fi?
