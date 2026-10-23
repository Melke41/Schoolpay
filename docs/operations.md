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

# 5. Check database connectivity
docker compose -f docker-compose.prod.yml exec backend curl -s http://localhost:8080/api/health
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
  
  # Prune dangling Docker images and build caches
  docker image prune -a -f
  docker builder prune -f
  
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

If a newly deployed image introduces a critical bug:

```bash
cd /opt/schoolpay

# 1. Identify previous working git commit SHA or tag
git log -n 5 --oneline

# 2. Pull previous backend image (tagged by git commit SHA in Docker Hub)
PREVIOUS_SHA="a504565"
docker pull "${DOCKER_USERNAME}/schoolpay-backend:${PREVIOUS_SHA}"

# 3. Update docker-compose image reference or environment override
docker-compose -f docker-compose.prod.yml run -d --name backend_rollback \
  -e IMAGE="${DOCKER_USERNAME}/schoolpay-backend:${PREVIOUS_SHA}"

# Or update docker-compose.prod.yml image tag and recreate
docker compose -f docker-compose.prod.yml up -d --no-deps backend

# 4. Verify health
curl -f http://localhost:8080/api/health
```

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
logging:
  driver: "json-file"
  options:
    max-size: "50m"
    max-file: "5"
```
Maximum log footprint per container is capped at 250MB.

### Common Log Inspection Commands
```bash
# Follow logs live
docker compose -f docker-compose.prod.yml logs -f backend

# Show last 500 lines of backend logs
docker compose -f docker-compose.prod.yml logs --tail=500 backend

# Show slow requests (>1500ms)
docker compose -f docker-compose.prod.yml logs backend | grep "SLOW_REQUEST"
```
