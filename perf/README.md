# SchoolPay Performance & Reliability Suite (`perf/`)

Executable load-test scripts targeting SchoolPay's public, parent, and school-admin endpoints, sized against the Step 1 target production scale:
- **30+ schools**
- **~1,000+ students/school (30,000+ students)**
- **~500+ concurrent parents hitting checkout at the monthly fee deadline**

## Files

| File | Purpose | Dependencies |
|---|---|---|
| `perf/run_baseline.py` | Zero-dependency Python 3 load runner with keep-alive HTTP connections, configurable concurrency/RPS, and p50/p95/p99 latency breakdown | Python 3.8+ stdlib only |
| `perf/k6-baseline.js` | k6 load-test script with `smoke`, `deadline-500` (ramps to 500 VUs), and `admin-reads` profiles | `k6` (`grafana/k6`) |

## Quick Start (Python 3 — Zero Installs)

### 1. Bounded local smoke test against `/api/health`
```bash
python3 perf/run_baseline.py \
  --base-url http://localhost:8080 \
  --mode health \
  --concurrency 30 \
  --duration 10
```

### 2. Bounded local smoke test against `/api/reference/client-config`
> **Note on `RateLimitFilter`:** `/api/health` is exempted in `RateLimitFilter.java`, whereas `/api/reference/client-config` is subject to `rate-limit.api.requests` (`100 req/min` default, `500 req/min` in `dev` profile) per client IP. To benchmark server throughput without single-IP throttling, either cap `--rps` below the per-minute bucket or pass `--spread-client-ip` in controlled test environments.
```bash
python3 perf/run_baseline.py \
  --base-url http://localhost:8080 \
  --mode client-config \
  --concurrency 20 \
  --duration 10 \
  --rps 25
```

### 3. Authenticated Parent + Admin Read Baseline
```bash
PARENT_PHONE=0911000001 PARENT_PIN=1234 \
ADMIN_PHONE=0911000000 ADMIN_PASSWORD=changeme \
python3 perf/run_baseline.py \
  --base-url http://localhost:8080 \
  --mode auth-read \
  --concurrency 30 \
  --duration 15
```

### 4. Monthly Deadline 500-Concurrent-Parent Simulation (Staging Only)
Run against a staging environment with production-like HikariCP (`maximum-pool-size >= 25`) and PostgreSQL:
```bash
PARENT_PHONE=0911000001 PARENT_PIN=1234 \
python3 perf/run_baseline.py \
  --base-url https://staging.schoolpay.example \
  --mode deadline-500 \
  --concurrency 500 \
  --duration 60 \
  --spread-client-ip
```

## Quick Start (k6)

```bash
# Public smoke (20 VUs, 10s)
k6 run -e BASE_URL=http://localhost:8080 -e PROFILE=smoke perf/k6-baseline.js

# 500 concurrent parent deadline ramp (staging)
k6 run -e BASE_URL=https://staging.schoolpay.example \
  -e PROFILE=deadline-500 \
  -e PARENT_PHONE=0911000001 -e PARENT_PIN=1234 \
  -e SPREAD_IP=true \
  perf/k6-baseline.js
```

## Capacity Math Summary (500 Concurrent Parents)
- **Active DB concurrency:** With ~20–30 ms average DB transaction time and parent think time/gateway checkout latency, 500 concurrent active parents generate ~150–400 DB queries/sec.
- **Current default `hikari.maximum-pool-size=3` (and `application-prod.properties` `=10`):** Under `maximum-pool-size=3`, if 1 connection is held by `AdvisoryLockService.tryLock()` during a scheduled job, only **2 connections** remain for 500 parents + `@Async` audit logs — guaranteed `connection-timeout=30000` (30s) pool exhaustion!
- **Recommended `application-prod.properties` pool sizing:** `maximum-pool-size=25` (or `20–30` depending on Postgres `max_connections` / Supabase session-pooler limits), `minimum-idle=5`, `connection-timeout=5000` (fail fast at 5s rather than queuing 30s), `leak-detection-threshold=10000`.
