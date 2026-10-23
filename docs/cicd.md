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
    - Sets up Docker Buildx and builds backend and frontend images using GitHub Actions caching.
  - `security-scan`:
    - Runs after `backend-test`.
    - Executes OWASP Dependency Check with CVSS score threshold of 9 and `suppression.xml`.
    - Uploads vulnerability scan report.

#### 2. CD — Deploy to Production (`.github/workflows/cd.yml`)
- **Triggers**:
  - Pushes directly to `main` (via merged pull request).
  - Manual triggers (`workflow_dispatch`) with environment selection (`production` or `staging`).
- **Jobs**:
  - Builds and tags Docker images with `:latest` and `:${{ github.sha }}`.
  - Pushes images to Docker Hub registry.
  - SSHs into DigitalOcean droplet via `appleboy/ssh-action`.
  - Executes rolling update via `docker-compose.prod.yml` and `.env.production`.
  - Performs automated health check on `${{ secrets.HEALTH_CHECK_URL }}`.
  - Emits success/failure notifications.

### Git Branching Strategy
- `feature/*`: Development of individual features/fixes. PRs submitted to `develop`.
- `develop`: Integration branch where CI runs tests on every commit/PR.
- `main`: Production release branch protected with required review and CI checks. Merging to `main` triggers automated deployment.

### Spring Boot Profiles
- `dev` (`application-dev.properties`): Verbose logging, relaxed rate limits, all payment gateways in sandbox mode.
- `staging` (`application-staging.properties`): Info logging, production rate limits, sandbox payment providers, report notifications enabled.
- `prod` (`application-prod.properties`): Minimal logging (WARN/ERROR), strict rate limits, production payment gateways, HikariCP connection pool tuning (pool-size: 10, min-idle: 2).
- `test` (`application-test.properties`): Embedded PostgreSQL 16 database, zero external dependencies, isolated integration test suite.
