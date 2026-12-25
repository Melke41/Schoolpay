# SchoolPay Deployment Guide

## Prerequisites
- DigitalOcean account
- Domain name (schoolpay.et or similar)
- Docker Hub account
- GitHub repository with secrets configured

## Step 1 — Create DigitalOcean Droplet

1. Log in to DigitalOcean
2. Create Droplet:
   - Image: Ubuntu 22.04 LTS
   - Size: Basic — $12/month (2GB RAM, 1 CPU, 50GB SSD)
   - Region: Frankfurt (closest to Ethiopia)
   - Authentication: SSH Key (add your public key)
   - Hostname: schoolpay-prod

3. Note the droplet IP address

## Step 2 — Point Domain to Droplet

In your domain registrar:
- Add A record: schoolpay.et → [droplet IP]
- Add A record: www.schoolpay.et → [droplet IP]
- Wait 5-30 minutes for DNS propagation

## Step 3 — Setup Server

SSH into the droplet:
```bash
ssh root@[droplet-ip]
```

Run the setup script:
```bash
curl -o setup.sh https://raw.githubusercontent.com/Melke41/Schoolpay/main/scripts/setup-droplet.sh
bash setup.sh
```

## Step 4 — Deploy Application

Switch to schoolpay user:
```bash
su - schoolpay
cd /opt/schoolpay
```

Copy production files (re-sync `docker-compose.prod.yml` whenever compose configuration changes in the repo):
```bash
# Copy from your local machine:
scp docker-compose.prod.yml schoolpay@[droplet-ip]:/opt/schoolpay/
scp scripts/env.production.template schoolpay@[droplet-ip]:/opt/schoolpay/.env.production
```

Edit the environment file:
```bash
nano .env.production
# Fill in all values
# IMPORTANT: Use Supabase Session Pooler port 5432 (NEVER transaction pooler 6543)
# for both DB_URL and DB_BACKUP_URL.
```

Pull and start services using an immutable commit SHA tag:
```bash
export TAG="<git-commit-sha>"
export BACKEND_IMAGE="melke41/schoolpay-backend:${TAG}"
export FRONTEND_IMAGE="melke41/schoolpay-frontend:${TAG}"

docker pull "${BACKEND_IMAGE}"
docker pull "${FRONTEND_IMAGE}"
docker-compose -f docker-compose.prod.yml \
    --env-file .env.production up -d
```

## Step 5 — Setup SSL

```bash
bash /opt/schoolpay/scripts/setup-ssl.sh
```

## Step 6 — Verify Deployment

```bash
# Check containers are running
docker ps

# Check backend health
curl https://schoolpay.et/api/health

# Check logs
docker logs schoolpay-backend --tail 50
docker logs schoolpay-frontend --tail 20
```

## Step 7 — Add GitHub Secrets

In GitHub → Settings → Secrets:
- DOCKER_USERNAME: your Docker Hub username
- DOCKER_PASSWORD: your Docker Hub token
- DO_HOST: [droplet IP]
- DO_USERNAME: schoolpay
- DO_SSH_KEY: [private SSH key]
- API_URL: https://schoolpay.et/api
- HEALTH_CHECK_URL: https://schoolpay.et/api/health

## Monitoring

View real-time logs:
```bash
docker logs -f schoolpay-backend
```

Check resource usage:
```bash
docker stats
```

Restart a service:
```bash
docker-compose -f docker-compose.prod.yml restart backend
```

## Single-Droplet Operational Limits & Safeguards

1. **Zero-Downtime Caveat (`--no-deps` on 1 Droplet)**:
   - Production runs a single `schoolpay-backend` container on one DigitalOcean droplet (2GB RAM, 1 vCPU).
   - Running `docker-compose ... up -d --no-deps backend` stops the active container and starts the replacement in place. Expect a **30–90 second API outage** (Nginx 502/503) during JVM startup and Flyway migration checks. True zero-downtime requires blue-green containers behind Nginx upstream or multiple backend instances behind a load balancer.
2. **Database Connection Pooling (`5432` vs `6543`)**:
   - Both `DB_URL` (HikariCP + Flyway) and `DB_BACKUP_URL` (`pg_dump`) **must** use Supabase **Session Pooler (port `5432`)** or direct PostgreSQL connectivity.
   - **Never** use Supabase Transaction Pooler (port `6543`), which breaks Flyway migration locks, PostgreSQL advisory locks (`pg_try_advisory_lock` / `pg_advisory_xact_lock`) used by scheduled jobs, and `pg_dump`.
3. **Backup Verification**:
   - `scripts/backup/backup-db.sh` validates each custom-format dump with `pg_restore --list` before `age` encryption and remote upload.
   - Schedule and document regular end-to-end restore drills with `scripts/backup/restore-test.sh` against a non-production database to verify the offline `age` private key and recovery time.

## Rollback

CD uses immutable Git SHA image tags (`:${TARGET_SHA}`) and automatically attempts container rollback if either container fails its health check or external `HEALTH_CHECK_URL` verification fails.

### Option A — GitHub Actions Manual Rollback (Recommended)
1. Go to **Actions → CD — Deploy to Production → Run workflow**.
2. Select `environment: production` and enter the previous known-good full Git commit SHA in **`image_tag`**.
3. The workflow skips building new images and deploys `schoolpay-backend:<image_tag>` and `schoolpay-frontend:<image_tag>` directly, followed by bounded HTTP verification.

### Option B — Manual SSH Rollback on Droplet
```bash
cd /opt/schoolpay
export TAG="<previous-sha>"   # or check: cat .previous_backend_image
export BACKEND_IMAGE="melke41/schoolpay-backend:${TAG}"
export FRONTEND_IMAGE="melke41/schoolpay-frontend:${TAG}"

docker pull "${BACKEND_IMAGE}"
docker pull "${FRONTEND_IMAGE}"
docker-compose -f docker-compose.prod.yml --env-file .env.production up -d --no-deps backend frontend

for i in $(seq 1 12); do
  body=$(curl -sS --max-time 10 http://localhost:8080/api/health || true)
  if echo "$body" | grep -q '"UP"'; then
    echo "Rollback healthy!"
    break
  fi
  sleep 5
done
```

> [!WARNING]
> **Flyway Schema Migrations:** Rolling back container images does **not** revert already-applied Flyway `V*` SQL migrations. If a release included a breaking schema change, restore from backup or apply a forward-fix migration.

---

## Frontend Deployment — Vercel

### Option A: Deploy via Vercel CLI

Install Vercel CLI:
```bash
npm install -g vercel
```

Deploy from frontend directory:
```bash
cd frontend
vercel --prod
```

Set environment variables in Vercel dashboard:
- VITE_API_BASE_URL: https://api.schoolpay.et/api
- VITE_SENTRY_DSN: (Optional) https://public_key@oXXXXXX.ingest.us.sentry.io/XXXXXXX (leave blank to disable frontend Sentry)

### Option B: Deploy via GitHub Integration

1. Go to vercel.com → New Project
2. Import GitHub repo: Melke41/Schoolpay
3. Configure:
   - Root Directory: frontend
   - Build Command: npm run build
   - Output Directory: dist
   - Node.js Version: 20
4. Add Environment Variables:
   - VITE_API_BASE_URL = https://api.schoolpay.et/api
   - VITE_SENTRY_DSN = (Optional) https://public_key@oXXXXXX.ingest.us.sentry.io/XXXXXXX
5. Deploy

### Custom Domain on Vercel

1. Vercel Dashboard → Project → Settings → Domains
2. Add domain: schoolpay.et
3. Vercel provides SSL automatically
4. Update DNS:
   - A record: @ → 76.76.21.21 (Vercel IP)
   - CNAME: www → cname.vercel-dns.com

### Vercel vs DigitalOcean Frontend

Option A (Vercel):
- FREE for personal projects
- Global CDN — fast everywhere
- Automatic SSL
- Zero config deployments
- Best for: frontend only

Option B (DigitalOcean with nginx):
- Paid ($12/month includes frontend)
- Full control
- Same server as backend
- Best for: keeping everything together

RECOMMENDATION: Use Vercel for frontend, DigitalOcean for backend. This is the modern JAMstack approach.

### Local release hardening draft

Run `python3 scripts/test-infrastructure.py` with Docker Compose v2 to render both profiles with dummy values. No registry or database connection is needed. Set `SPRING_PROFILES_ACTIVE` to exactly `staging` or `prod` when invoking the deployment script manually. Each host must have its own database, credentials, MFA encryption key, explicit HTTPS origins and provider URLs. Use sandbox credentials and staging callback and return URLs on staging. Provide both release image references for direct Compose commands. The deployment script derives them from a full 40-character Git SHA.

The Docker frontend uses same-origin `/api`. Before switching images, verify the host proxy matches `scripts/nginx/schoolpay.conf` with the correct environment domains and certificates. It must terminate TLS, overwrite client forwarding headers and route both `/api/` and `/health` to the backend. The proxy assumes a direct internet connection. Configure trusted real IP sources first if adding a CDN. Use the HTTPS `/health` URL for CD verification. Docker checks readiness inside the container. Database failure should make readiness return 503 while liveness remains healthy. Test these responses and a graceful SIGTERM under load on a disposable staging stack before rollout. Existing host proxy configurations are not replaced by CD.
