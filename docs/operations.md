# SchoolPay — On-Call Operations Runbook

## 1. Incident Response — First 5 Checks

When an alert triggers at 2am, perform these 5 checks in order:

```bash
# 1. SSH into the droplet
ssh -i ~/.ssh/schoolpay_droplet root@<DROPLET_IP>

# 2. Check container status
cd /opt/schoolpay
docker compose -f docker-compose.prod.yml ps

# 3. Check system resource usage (RAM, CPU, Root Disk)
free -m
uptime
df -h /

# 4. Inspect latest backend error logs
docker compose -f docker-compose.prod.yml logs --tail=100 backend

# 5. Check backend health endpoint (from host or via wget inside Alpine JRE container)
curl -sS http://localhost:8080/api/health
# Or inside container:
docker compose -f docker-compose.prod.yml exec backend wget -qO- http://localhost:8080/api/health
```

---

## 2. Alerts Catalog & Runbooks

### Alert 1: Backup Dead-Man's-Switch Failed (Healthchecks.io)
- **Meaning**: Daily backup script at 01:30 Africa/Addis_Ababa did NOT report success within the expected window (25 hours grace period).
- **First Checks**:
  ```bash
  # Check systemd backup timer status
  systemctl status schoolpay-backup.timer
  
  # Inspect backup service journal logs
  journalctl -u schoolpay-backup.service --no-pager -n 50
  
  # Run backup manually in dry-run mode
  /opt/schoolpay/scripts/backup/backup-db.sh --dry-run
  ```
- **Common Root Causes**:
  - `pg_dump` version mismatch after server update. Fix: `apt-get install -y postgresql-client-16`.
  - Object storage credentials expired or bucket full.
  - Supabase connectivity blip or transaction pooler port 6543 mistakenly configured.

---

### Alert 2: UptimeRobot Alert (HTTP 5xx or Timeout)
- **Meaning**: Public health check (`https://schoolpay.et/health` or `/api/health`) returned non-200.
- **First Checks**:
  ```bash
  # Check if Nginx reverse proxy is running
  systemctl status nginx
  
  # Check backend container restart count
  docker inspect --format='{{.RestartCount}}' schoolpay-backend
  
  # View backend crash logs
  docker compose -f docker-compose.prod.yml logs --tail=200 backend
  ```
- **Action**: If Out-of-Memory (OOM) killed, restart container:
  ```bash
  docker compose -f docker-compose.prod.yml restart backend
  ```

---

### Alert 3: Sentry Spike or New Issue Alert
- **Meaning**: An unhandled 5xx exception occurred or high error rate detected.
- **Action**:
  1. Open the Sentry issue details.
  2. Read the scrubbed stack trace and note the `requestId` tag and `schoolId` tag.
  3. Query the droplet logs for the full trace using the `requestId`:
     ```bash
     docker compose -f docker-compose.prod.yml logs backend | grep "req-XXXXX"
     ```

---

### Alert 4: Disk Usage Above 80%
- **Meaning**: Root partition `/` has less than 20% free space remaining.
- **Action**:
  ```bash
  # Check Docker disk usage
  docker system df
  
  # Prune dangling Docker images (safe: preserves tagged rollback SHAs) and build caches
  docker image prune -f
  docker builder prune -f
  # Emergency only — removes unused tagged images too (rollback will re-pull from Docker Hub):
  # docker image prune -a -f
  
  # Clear systemd journal logs older than 7 days
  journalctl --vacuum-time=7d
  ```

---

### Alert 5: SSL Certificate Expiring in <= 14 Days
- **Meaning**: Let's Encrypt automated renewal failed.
- **Action**:
  ```bash
  # Test renewal dry-run
  certbot renew --dry-run
  
  # Force renewal
  certbot renew --force-renewal
  systemctl reload nginx
  ```

---

## 3. Tracing Requests by Report ID (Reference)

When a school admin reports an issue with a reference ID (e.g. `Reference: 7b3e2189`):

```bash
cd /opt/schoolpay

# Stream logs filtering by the exact Request ID
docker compose -f docker-compose.prod.yml logs backend | grep -C 5 "7b3e2189"
```

The log output will display the exact method, route template, duration ms, and any structured exception details without leaking parent or child PII.

---

## 4. Rollback Procedure for Bad Deployments

CD deploys immutable Git SHA tags (`:${TARGET_SHA}`) and records the previous running images in `/opt/schoolpay/.previous_backend_image` and `/opt/schoolpay/.previous_frontend_image`.

### Option A — GitHub Actions Manual Rollback
Trigger **Actions → CD — Deploy to Production → Run workflow** with `environment: production` and `image_tag: <previous-full-sha>`.

### Option B — Manual SSH Rollback on Droplet
If a newly deployed image introduces a critical bug or fails health probes, perform an immediate manual rollback to the previous known-good Git SHA:

```bash
cd /opt/schoolpay

# 1. Identify previous working git commit SHA (from .previous_backend_image, git log, or Docker Hub)
cat .previous_backend_image
export TAG="<previous-sha>"

# 2. Pull previous backend & frontend images tagged with that SHA
export BACKEND_IMAGE="${DOCKER_USERNAME:-melke41}/schoolpay-backend:${TAG}"
export FRONTEND_IMAGE="${DOCKER_USERNAME:-melke41}/schoolpay-frontend:${TAG}"
docker pull "${BACKEND_IMAGE}"
docker pull "${FRONTEND_IMAGE}"

# 3. Recreate containers (single droplet: causes ~30-90s API outage during JVM boot)
docker-compose -f docker-compose.prod.yml --env-file .env.production up -d --no-deps backend frontend

# 4. Verify bounded HTTP 200 + JSON "UP" health probe (12 x 5s)
for i in $(seq 1 12); do
  body=$(curl -sS --max-time 10 http://localhost:8080/api/health || true)
  if echo "$body" | grep -q '"UP"'; then
    echo "Rollback verified healthy ($i/12)!"
    break
  fi
  echo "Waiting for rollback health check... ($i/12)"
  sleep 5
done
```

> [!WARNING]
> **Flyway Migration Caveat:** Rolling back container images does **not** undo Flyway `V*` SQL migrations already committed to PostgreSQL. If the failed release included an incompatible schema change, restore from backup or apply a forward-fix migration.

---

## 5. Temporary Emergency Kill Switch (Disabling Payments)

If a payment gateway or banking API goes rogue and you must temporarily stop parents from initiating digital transactions without taking down the portal:

### Manual Method (Zero Code Changes Required)
1. In `/opt/schoolpay/.env.production`, temporarily point gateway URLs to dummy offline addresses or toggle sandbox:
   ```env
   TELEBIRR_SANDBOX=true
   CBE_SANDBOX=true
   ```
2. Restart backend:
   ```bash
   docker compose -f docker-compose.prod.yml up -d --no-deps backend
   ```
3. Parents attempting to pay will see sandbox mock or clear error messages while administrators can still view student records, generate receipts, and manage classes.

---

## 6. Docker Log Management & Rotation

SchoolPay's `docker-compose.prod.yml` enforces log rotation to prevent disk exhaustion:
```yaml
# backend
logging:
  driver: "json-file"
  options:
    max-size: "10m"
    max-file: "5"
```
Maximum log footprint is capped at **50MB** for `backend` (`10m` x `5`) and **15MB** for `frontend` (`5m` x `3`).

## 6a. Single-Droplet Operational Limits & Backup Verification

- **Single-Droplet Restart Outage (`--no-deps`)**: Production runs one `schoolpay-backend` container on a single droplet (`2GB RAM, 1 vCPU`). `docker-compose ... up -d --no-deps backend` stops and replaces the container in place, causing a **30–90 second outage** during JVM boot rather than true zero-downtime.
- **Supabase Session Pooler (`5432`) vs Transaction Pooler (`6543`)**: Both `DB_URL` (HikariCP + Flyway) and `DB_BACKUP_URL` (`pg_dump`) must use **Session Pooler port `5432`** (or direct connection). Transaction Pooler port `6543` breaks Flyway locks, PostgreSQL advisory locks (`pg_try_advisory_lock` / `pg_advisory_xact_lock`), and `pg_dump`.
- **Backup Verification**: `scripts/backup/backup-db.sh` validates dumps via `pg_restore --list` before `age` encryption and remote upload. Periodically run `scripts/backup/restore-test.sh` against a disposable database to prove end-to-end recovery with the offline `age` private key.

### Common Log Inspection Commands
```bash
# Follow logs live
docker compose -f docker-compose.prod.yml logs -f backend

# Show last 500 lines of backend logs
docker compose -f docker-compose.prod.yml logs --tail=500 backend

# Show slow requests (>1500ms)
docker compose -f docker-compose.prod.yml logs backend | grep "SLOW_REQUEST"
```

---

## 7. Scheduled Background Jobs Catalog (Single Source of Truth)

The following table lists every `@Scheduled` background job in the SchoolPay codebase, verified against literal source code declarations:

| Job Name | Class & Method | Cron Expression | Execution Time & Zone | Advisory Lock Key | Description / Purpose | Default State |
|---|---|---|---|---|---|---|
| **Late Fee Assessment Job** | `com.schoolpay.service.LateFeeService.runDailyLateFeeJob` | `0 0 1 * * *` | 01:00 AM `Africa/Addis_Ababa` | `7429183743L` (dedicated conn) | Evaluates past-due student charges and assesses a single late fee for schools with late fees enabled. | **OFF** (`late_fee_enabled = false`) |
| **Pre-Due Reminder Job** | `com.schoolpay.service.PreDueReminderService.runDailyPreDueReminderJob` | `0 30 7 * * *` | 07:30 AM `Africa/Addis_Ababa` | `7429183744L` (dedicated conn) | Sends payment reminder SMS messages to parents for charges due in `reminder_days_before_due` days. | **OFF** (`reminder_days_before_due = 0`) |
| **Monthly Charge Generation Job** | `com.schoolpay.service.ChargeService.runMonthlyChargeGeneration` | `0 0 3 1 * ?` | 03:00 AM on 1st of month `Africa/Addis_Ababa` | `7429183742L` (dedicated conn) | Generates and ensures monthly student charges across active and trial schools. | **ACTIVE** |
| **Daily Payment Reconciliation Job** | `com.schoolpay.config.ScheduledTasks.runDailyPaymentReconciliation` | `0 30 2 * * *` | 02:30 AM `Africa/Addis_Ababa` | `987654321L` (xact) | Reconciles recent digital payments with gateway transaction states. | **ACTIVE** |
| **Pending Payment Expiry Job** | `com.schoolpay.config.ScheduledTasks.expireStalePendingPayments` | `0 */5 * * * *` | Every 5 minutes (System time) | `987654322L` (xact) | Queries gateway status for stale PENDING payments (>30m) and marks uncompleted ones as EXPIRED. | **ACTIVE** |
| **Cleanup Expired Refresh Tokens** | `com.schoolpay.config.ScheduledTasks.cleanupExpiredTokens` | `0 0 2 * * *` | 02:00 AM `UTC` (05:00 AM `EAT`) | None | Deletes expired JWT refresh tokens from database. | **ACTIVE** |
| **Cleanup Login Attempts** | `com.schoolpay.config.ScheduledTasks.cleanupLoginAttempts` | `0 0 3 * * *` | 03:00 AM `UTC` (06:00 AM `EAT`) | None | Prunes stale rate limiting IP/login attempt records. | **ACTIVE** |
| **Check Overdue Subscriptions** | `com.schoolpay.config.ScheduledTasks.checkOverdueSubscriptions` | `0 0 6 * * *` | 06:00 AM `UTC` (09:00 AM `EAT`) | None | Checks unpaid SaaS school subscriptions and flags them OVERDUE. | **ACTIVE** |
| **Generate Monthly Subscriptions** | `com.schoolpay.config.ScheduledTasks.generateMonthlySubscriptions` | `0 0 5 1 * *` | 05:00 AM on 1st `UTC` (08:00 AM `EAT`) | None | Generates monthly school subscription billing records. | **ACTIVE** |
| **Check Expiring Subscriptions** | `com.schoolpay.config.ScheduledTasks.checkExpiringSubscriptions` | `0 0 6 * * *` | 06:00 AM `UTC` (09:00 AM `EAT`) | None | Dispatches in-app notifications & SMS to schools expiring in 7 days. | **ACTIVE** |
| **Generate Monthly Reports** | `com.schoolpay.config.ScheduledTasks.generateMonthlyReports` | `0 0 4 1 * *` | 04:00 AM on 1st `UTC` (07:00 AM `EAT`) | None | Generates previous month's summary notification for active and trial schools. | **ACTIVE** |

### Reconciliation of Job Timings
- **Pre-Due Reminder Time**: Standardized to **07:30 AM EAT** (`0 30 7 * * *`, `Africa/Addis_Ababa`). Parent notification SMS messages are queued and delivered at the start of business hours.
- **Late-Fee Assessment Time**: Standardized to **01:00 AM EAT** (`0 0 1 * * *`, `Africa/Addis_Ababa`). Runs right after midnight to ensure all charges due yesterday are assessed before daily payment channels open, avoiding conflict with the 02:30 AM reconciliation job and 03:00 AM monthly charge generation.



---

## 11. Single-Droplet SPOF Mitigation & Rebuild Runbook

SchoolPay currently runs on a **single DigitalOcean droplet** (acceptable for 1–2 pilot schools, but a single point of failure for compute, Nginx TLS, and cron jobs).

### Cheapest Mitigation (~$1.20/mo on a $6/mo droplet)
1. **Enable DigitalOcean Automated Weekly Snapshots** (+20% of droplet cost, i.e., **~$1.20/mo** on a $6/mo 1GB–2GB droplet, or take a manual pre-release snapshot before major changes).
   - Snapshot restore creates a new droplet from the last weekly image in **~5–10 minutes**, preserving `/opt/schoolpay/.env.production`, `/etc/letsencrypt/`, and Docker configuration.
2. **Database & Object Storage Off-Droplet**:
   - PostgreSQL lives on **Supabase** (outside the droplet), and daily `age`-encrypted dumps + logos live on **Backblaze B2 / DO Spaces** (`scripts/backup/backup-db.sh`). Losing the droplet loses **zero** committed database rows.
3. **DNS Cutover**: Update `A` records (`schoolpay.et`, `www.schoolpay.et`, `api.schoolpay.et`) to the new droplet IP (keep DNS TTL at `300s` before planned maintenance).

### Cold Rebuild Runbook (From Fresh Ubuntu 22.04 Droplet)
If snapshots are unavailable, rebuild from scratch using the repo scripts:
1. Provision fresh Ubuntu 22.04 droplet with your SSH public key.
2. Clone/copy `scripts/` and `docker-compose.prod.yml` to the droplet.
3. Run server hardening & Docker install: `sudo bash scripts/setup-droplet.sh` (~3–5 min).
4. Restore `/opt/schoolpay/.env.production` (`chmod 600`) from your offline password manager / vault (~2 min).
5. Point DNS `A` records (`schoolpay.et`, `www.schoolpay.et`, `api.schoolpay.et`) to the new IP and run `sudo bash scripts/setup-ssl.sh` (~1–2 min once DNS propagates).
6. Pull & start immutable SHA images: `TARGET_SHA=<sha> DOCKER_USERNAME=<user> bash /opt/schoolpay/scripts/deploy-droplet.sh` (~2–3 min).
7. Re-enable backup/restore timers and monitoring cron (`monitor.sh`, `check-disk-and-certs.sh`) (~1 min).

### Tested Rebuild Time (Honest Assessment)
- **Measured in this repo:** The local dry-run verification of `deploy-droplet.sh` (container recreation + health probe + image retention) and script syntax/config validation completes in **< 10 seconds** locally, while a **full cold droplet rebuild** (OS `apt-get upgrade` + Docker install + `certbot` + image pull) has **not** been timed against a live DigitalOcean droplet from this offline worktree; estimated cold rebuild time is **10–15 minutes** (excluding DNS propagation), or **5–10 minutes** from a DigitalOcean Snapshot.
