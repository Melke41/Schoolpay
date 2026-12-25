# SchoolPay CI/CD Pipeline

## Overview
SchoolPay utilizes GitHub Actions for continuous integration (CI) and continuous deployment (CD).

### Workflows

#### 1. CI — Test & Build (`.github/workflows/ci.yml`)
- **Triggers**:
  - Pushes to `main`, `develop`, and `feature/**` branches.
  - Pull requests targeting `main`.
- **Jobs**:
  - `backend-test`:
    - Java 17 Temurin setup with Maven caching.
    - Runs unit/integration tests against Embedded PostgreSQL 16 binaries (no Docker required).
    - Uploads Surefire test reports (`backend/target/surefire-reports/`).
    - Packages backend JAR without tests and uploads `backend-jar` artifact.
  - `frontend-test`:
    - Node.js 20 setup with npm cache.
    - Runs `npm ci`.
    - Enforces TypeScript strict type checking via `npx tsc --noEmit`.
    - Builds production bundle via `npm run build` with `VITE_API_BASE_URL`.
    - Uploads `frontend-build` artifact (`frontend/dist/`).
  - `docker-build`:
    - Runs after `backend-test` and `frontend-test` pass.
    - Sets up Docker Buildx and builds backend and frontend images using GitHub Actions caching (`push: false`).
  - `security-scan`:
    - Runs after `backend-test`.
    - Verifies `backend/suppression.xml` is present and executes OWASP Dependency Check (`-DfailBuildOnCVSS=9`, `-DsuppressionFile=suppression.xml`).
    - **Blocking gate**: Fails CI on any un-suppressed CVSS >= 9 vulnerability (no `|| true` or `continue-on-error` bypass).
    - Uploads vulnerability scan report (`backend/target/dependency-check-report.html`) even on failure.
  - `frontend-security-scan`:
    - Runs `npm audit --audit-level=high` in `./frontend`.
    - **Blocking gate**: Fails CI if high or critical npm advisories are present.

#### 2. CD — Deploy to Production (`.github/workflows/cd.yml`)
- **Triggers & Strict Gating**:
  - `workflow_run` on completion of `CI — Test & Build` for `main`. The `deploy` and `deploy-frontend-vercel` jobs run **only** when `conclusion == 'success'`, `event == 'push'`, and `head_branch == 'main'`.
  - Manual trigger (`workflow_dispatch`) with:
    - `environment`: `production` (default) or `staging`.
    - `image_tag`: optional immutable Git SHA tag to deploy or roll back directly (skips Docker image rebuild and Sentry source map upload when provided).
- **Immutable SHA Deployment Flow**:
  - Checks out exact `TARGET_SHA` (`inputs.image_tag` for manual rollback, `workflow_run.head_sha` for CI-gated deploys, or `github.sha`).
  - Builds and pushes backend and frontend Docker images tagged strictly with `:${TARGET_SHA}` (no mutable `:latest` deploy tags).
  - Optionally uploads frontend source maps to Sentry (`SENTRY_AUTH_TOKEN` mapped at job level) and deletes `.map` files from `./dist`.
  - SSHs into the DigitalOcean droplet via `appleboy/ssh-action`:
    - Records currently running `schoolpay-backend` / `schoolpay-frontend` images in `/opt/schoolpay/.previous_backend_image` and `.previous_frontend_image`.
    - Pulls `...:${TARGET_SHA}` and exports `BACKEND_IMAGE`, `FRONTEND_IMAGE`, and `SENTRY_RELEASE=${TARGET_SHA}` for `docker-compose.prod.yml`.
    - Recreates `backend` via `docker-compose -f docker-compose.prod.yml --env-file .env.production up -d --no-deps backend` and polls container health (`24 x 5s = 120s`). On failure, prints tail logs and attempts automatic backend container rollback to the previous image.
    - Recreates `frontend` (`up -d --no-deps frontend`; Nginx runs on the host OS, not in Compose) and prunes dangling `<none>` images only (`docker image prune -f`) so previous SHA tags remain available locally.
  - Runs external HTTP verification (`12 x 5s = 60s`) against `${{ secrets.HEALTH_CHECK_URL }}`, requiring both HTTP `200` and JSON `"UP"`.
  - If external verification fails after droplet container recreation, runs an automatic rollback SSH step restoring `.previous_backend_image` and `.previous_frontend_image`.
  - Deploys frontend to Vercel (`deploy-frontend-vercel`) only for `production` when `deploy` succeeds.

### Single-Droplet Operational Limits & Database Pooling
- **Brief Startup Outage (`--no-deps`)**: Because production runs a single `schoolpay-backend` container on one DigitalOcean droplet, `up -d --no-deps backend` stops the running container and starts the new one in place. Expect a **30–90 second API outage** during JVM boot and Flyway startup rather than true zero-downtime.
- **Database Connection Pooling (Port `5432` vs `6543`)**: Always configure Supabase **Session Pooler (port `5432`)** or direct PostgreSQL connectivity for `DB_URL` and `DB_BACKUP_URL`. Never use Transaction Pooler (port `6543`), which breaks Flyway migration locks, PostgreSQL advisory locks used by `@Scheduled` jobs, and `pg_dump`.
- **Backup Verification**: Daily encrypted backups (`scripts/backup/backup-db.sh`) validate archives via `pg_restore --list` and ping Healthchecks.io; end-to-end restore drills must be verified periodically via `scripts/backup/restore-test.sh`.

### Git Branching Strategy
- `feature/*`: Development of individual features/fixes. PRs submitted to `develop`.
- `develop`: Integration branch where CI runs tests on every commit/PR.
- `main`: Production release branch protected with required review and CI checks. Merging to `main` triggers CI, and only a passing `CI — Test & Build` push run triggers CD.

### Spring Boot Profiles
- `dev` (`application-dev.properties`): Verbose logging, relaxed rate limits, all payment gateways in sandbox mode.
- `staging` (`application-staging.properties`): Info logging, production rate limits, sandbox payment providers, report notifications enabled.
- `prod` (`application-prod.properties`): Minimal logging (`WARN`/`ERROR` root, `INFO` for `com.schoolpay`), strict rate limits, HikariCP connection pool (`maximum-pool-size=10`, `minimum-idle=2`, `connection-timeout=30000`, `idle-timeout=600000`, `max-lifetime=1800000`), actuator restricted to `health,info` with `show-details=never`, and `app.seed-test-data=false`.
- `test` (`application-test.properties`): Embedded PostgreSQL 16 database, zero external dependencies, isolated integration test suite.

## Release evidence and manual gates

**Hold production and live payments until all approvals are recorded.** Configure
[required checks](branch-protection.md) and a protected production environment
with independent required reviewers and self-review disabled. Confirm these
settings in GitHub before enabling deployments. Repository files alone cannot
confirm that protection is active.

CI runs infrastructure and backup refusal checks in **Release Controls**. Backend
and frontend jobs compare JUnit reports with the checkout and publish suite counts
as `backend-evidence-<SHA>` and `frontend-evidence-<SHA>`. Missing, extra,
duplicated, empty, failed or skipped suites block the build. Reproduce from a
fresh checkout with frontend dependencies installed using the following commands.

```sh
set -e
python3 scripts/test_release_evidence.py
python3 scripts/test-infrastructure.py
bash scripts/backup/test-backup-key-refusal.sh
(cd backend && ./mvnw clean verify -B)
python3 scripts/release_evidence.py backend backend/target/surefire-reports
(cd frontend && npm test -- --reporter=default --reporter=junit --outputFile.junit=vitest.xml)
python3 scripts/release_evidence.py frontend frontend/vitest.xml
```

Inventory assumes one concrete suite per Java Test, Tests or IT source and
one suite per frontend TypeScript test or spec file under src. Review changes
to critical suite names and the required list together. Suite counts cannot
establish whether individual assertions cover the intended behavior.

For each candidate, record the full SHA, immutable image references, CI run,
dated evidence links, reviewer names, decision and rollback target in a
restricted release record. Keep credentials and family data out of the record.
Leave the release on hold for missing evidence, unresolved failures or a changed
candidate. Apply the same review to manual dispatch and verify the prior
candidate and current schema compatibility before approving a rollback.

- [ ] Independent engineering reviewer verifies all checks and scans for this SHA, reviews migration and security changes, and witnesses [synthetic acceptance](agents/INSPECTION.md).
- [ ] Operations confirms staging readiness, TLS, restricted database access, migration and rollback rehearsal, timed restore, alert delivery, on-call coverage and [load and recovery targets](pilot-status.md#gates-before-moving-money).
- [ ] Finance, school and privacy owners record provider sandbox acceptance, settlement and refund reconciliation, guardian access and retention decisions. Obtain separate authorization before live provider testing or collection.
- [ ] Product owner inspects the candidate and records an explicit go or hold decision. The production reviewer checks the evidence and approved scope before authorizing the environment.
