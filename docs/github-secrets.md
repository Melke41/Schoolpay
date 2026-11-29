# GitHub Secrets & Environments Required for CI/CD

Go to: **GitHub → Schoolpay repo → Settings → Secrets and variables → Actions**

---

## 1. CI Secrets (Repository-level)
- **None required for unit/IT tests** — CI uses Embedded PostgreSQL (`io.zonky.test:embedded-postgres`), so no external DB or Docker host is needed for `Backend Tests` or `Frontend Build & TypeScript Check`.
- `NVD_API_KEY` *(optional, recommended)*: NVD API v2 key to avoid rate-limiting on `Security Scan` (`dependency-check-maven`).

---

## 2. CD Secrets (Repository & Environment-scoped)

### Docker Hub (Repository-level)
- `DOCKER_USERNAME`: Docker Hub username
- `DOCKER_PASSWORD`: Docker Hub access token (read/write)

### DigitalOcean Droplet (Environment-scoped: `staging` and `production`)
- `DO_HOST`: Droplet public IP or hostname
- `DO_USERNAME`: SSH user (e.g. `schoolpay`)
- `DO_SSH_KEY`: Ed25519 private SSH key (passphrase-less deploy key, restricted to deploy user)

### Application & Health Probe (Environment-scoped: `staging` and `production`)
- `API_URL`:
  - `staging`: `https://staging-api.schoolpay.et/api` (or staging droplet URL)
  - `production`: `https://api.schoolpay.et/api`
- `HEALTH_CHECK_URL`:
  - `staging`: `https://staging-api.schoolpay.et/api/health`
  - `production`: `https://api.schoolpay.et/api/health`

### Vercel (Environment-scoped: `production`)
- `VERCEL_TOKEN`: from `vercel.com → Settings → Tokens`
- `VERCEL_ORG_ID`: from `vercel.com → Settings → General`
- `VERCEL_PROJECT_ID`: from project settings

### Error Tracking (Sentry — Optional)
- `SENTRY_DSN`: Backend Sentry DSN
- `VITE_SENTRY_DSN`: Frontend Sentry DSN (public DSN only, safe in client bundle)
- `SENTRY_AUTH_TOKEN`: Auth token for uploading & stripping source maps in `cd.yml` (never baked into Docker images)
- `SENTRY_ORG`: Sentry organization slug
- `SENTRY_PROJECT`: Sentry project slug

---

## 3. Runtime Secrets on the Droplet (`/opt/schoolpay/.env.production`, `chmod 600`)

These secrets live **only** in `/opt/schoolpay/.env.production` on the droplet (never in Git, never baked into Docker `Dockerfile`s, and never printed in CI/CD logs):

### Chapa Payment Gateway (Temporary Primary Rail)
- `CHAPA_ENABLED=true`
- `CHAPA_SANDBOX=false` (`true` for staging/dev without live keys)
- `CHAPA_SECRET_KEY`: Chapa secret key (`CHASECK_TEST-*` for staging, `CHASECK-*` for production)
- `CHAPA_WEBHOOK_SECRET`: Chapa webhook HMAC-SHA256 secret
- `CHAPA_BASE_URL=https://api.chapa.co/v1`
- `CHAPA_CALLBACK_URL=https://api.schoolpay.et/api/payments/webhook/chapa`
- `CHAPA_RETURN_URL=https://schoolpay.et/parent/payment/result`
- `CHAPA_DEFAULT_FEE_PERCENT=2.50`
- `CHAPA_DEFAULT_FEE_FLAT=0.00`

### Database, Auth & Integrations
- `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `DB_BACKUP_URL` (Session Pooler port `5432`, URL-encoded password)
- `JWT_SECRET` (64+ byte random secret from `scripts/generate-secrets.sh`)
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY`
- `AT_USERNAME`, `AT_API_KEY` (Africa's Talking SMS)
- `APP_CORS_ALLOWED_ORIGINS` (`https://schoolpay.et` in production)
- `AGE_PUBLIC_KEY` (public key only; `AGE-SECRET-KEY-*` stays offline)
- `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` (free-tier alerting)

### Secret Hygiene Verification
- `backend/Dockerfile` and `frontend/Dockerfile` **never** `COPY` `.env*` files or accept secret `ARG`s (only public `VITE_API_BASE_URL` and `VITE_SENTRY_DSN`).
- `cd.yml` strips `*.map` after Sentry upload and never echoes secret values.

---

## 4. GitHub Environments Setup
Create two environments in **GitHub → Settings → Environments**:
1. **`staging`**:
   - Auto-deploys on `main` after `CI — Test & Build` succeeds.
   - No required reviewers.
2. **`production`**:
   - **Required reviewers**: Add yourself / lead maintainer (enforces manual approval before `deploy-production` runs).
   - **Deployment branches and tags**: Selected branches → `main` only.

---

## 5. Branch Protection Rules (`main`)
See [branch-protection.md](./branch-protection.md) for the exact required status checks (`Backend Tests`, `Frontend Build & TypeScript Check`, `Docker Build & Trivy Scan`, `Security Scan`, `Frontend Dependency Audit`).
