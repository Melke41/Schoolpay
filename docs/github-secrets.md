# GitHub Secrets Required for CI/CD

Go to: GitHub → Schoolpay repo → Settings → 
Secrets and variables → Actions

## CI Secrets (needed for tests)
None required — CI uses Embedded PostgreSQL 16 binaries (no external database or Docker required)

## CD Secrets (needed for deployment)

### Docker Hub
- DOCKER_USERNAME: your Docker Hub username
- DOCKER_PASSWORD: your Docker Hub access token

### DigitalOcean Droplet
- DO_HOST: droplet IP address
- DO_USERNAME: ubuntu (or your SSH user)
- DO_SSH_KEY: private SSH key content

### Application
- API_URL: https://schoolpay.et/api
- HEALTH_CHECK_URL: https://schoolpay.et/api/health

### Vercel Secrets
- VERCEL_TOKEN: from vercel.com → Settings → Tokens
- VERCEL_ORG_ID: from vercel.com → Settings → General
- VERCEL_PROJECT_ID: from project settings

### Error Tracking (Sentry — Optional)
- SENTRY_DSN: backend Sentry DSN (e.g. https://key@oXXXXXX.ingest.sentry.io/XXXXXXX)
- VITE_SENTRY_DSN: frontend Sentry DSN (e.g. https://pubkey@oXXXXXX.ingest.sentry.io/XXXXXXX)
- SENTRY_AUTH_TOKEN: auth token for uploading frontend source maps (optional, skipped if unset)
- SENTRY_ORG: Sentry organization slug
- SENTRY_PROJECT: Sentry project slug

## Repository Environments
Create a "production" environment in:
GitHub → Settings → Environments → New environment

Add protection rules:
- Required reviewers: yourself
- Deployment branches: main only

## Branch Protection Rules

Go to: GitHub → Settings → Branches → 
Add rule for "main"

Enable:
- Require pull request reviews (1 reviewer)
- Require status checks to pass:
  - Backend Tests
  - Frontend Build & TypeScript Check
  - Docker Build Check
- Require branches to be up to date
- Restrict pushes to main (only via PR)
