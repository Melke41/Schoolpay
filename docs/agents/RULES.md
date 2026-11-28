# SchoolPay Agent Engineering Rules

All specialist agents (`payments`, `security`, `qa`, `devops`, `reliability`) MUST follow these rules without exception.

---

## 1. Git & Branch Discipline
- Work exclusively on your assigned branch: `agent/<role>/<task>` branched from `phase12-step1`.
- Make small, focused, descriptive commits.
- **Never** force-push (`git push --force`) or rewrite shared history.
- **Never** commit secrets, API keys, passwords, JWT secrets, or real credentials (even test keys). Keys belong ONLY in environment variables or GitHub Secrets.

## 2. File Ownership & Shared-File Protocol
Only modify files inside your assigned ownership boundary:
- **Payments:** `backend/src/main/java/com/schoolpay/gateway/**`, `Payment*` / `Subscription*` payment services & controllers, `PaymentConfig.java`, payment DTOs, payment frontend pages (`ParentPayPage.tsx`, `ParentPaymentResultPage.tsx`, `SubscriptionPaymentPage.tsx`, `SubscriptionPaymentResultPage.tsx`), payment SQL migrations (requested via BOARD), `docs/payments.md`.
- **Security:** `SecurityConfig.java`, `CorsConfig.java`, `CookieUtil.java`, `RateLimitService.java`, `RateLimitFilter.java`, `ProductionConfigValidator.java`, security-related configs/fixes, `docs/data-protection.md`, `docs/tenant-isolation*.md`, `docs/rls-activation.md`, security docs.
- **QA:** `backend/src/test/**`, frontend unit/E2E tests & test config, `e2e/`, coverage config.
- **DevOps:** `.github/workflows/**`, `**/Dockerfile*`, `docker-compose*`, `frontend/nginx.conf`, `scripts/**`, `docs/cicd.md`, `docs/deployment-guide.md`, `docs/operations.md`, `docs/monitoring-setup.md`.
- **Reliability:** `perf/**` (new), cache/HikariCP/scheduler configuration & tuning, non-payment query/index optimizations, load-test reports.
- **Lead Only:** `docs/agents/BOARD.md`, `docs/production-readiness.md`, branch merges, shared-file serialization.

### Shared Files Rule
Shared files (`backend/pom.xml`, `frontend/package.json`, `frontend/package-lock.json`, `application*.properties`, Flyway `db/migration/V*` numbering) MUST NOT be edited directly without a request logged in `docs/agents/BOARD.md`. The **Lead Engineer** serializes all edits to shared files to prevent migration collisions and lockfile conflicts.

## 3. Truthfulness, Verification & Documentation Standards
- **Never claim tests pass unless you ran them after your final edit.** Paste the exact command and actual output summary into your report.
- **Never invent third-party API behavior.** For Chapa, Telebirr, CBE Birr, GitHub Actions, etc., read official documentation and cite the exact URL in your report. If docs conflict or leave behavior ambiguous, state the conflict explicitly.
- **Never guess about money** (commissions, rounding, settlement, currency, or refunds). Stop and escalate to Lead/human.

## 4. Task Status & Review Gate
- Specialist agents may set their task status ONLY to `IN-PROGRESS`, `BLOCKED`, or `READY-FOR-REVIEW`.
- **Only the Lead Engineer** sets `APPROVED`, `CHANGES-REQUESTED`, or `MERGED`.

## 5. Mandatory Report Format
Before marking a task `READY-FOR-REVIEW`, write a report at:
`docs/agents/reports/<role>-<yyyy-mm-dd>.md` (e.g. `docs/agents/reports/security-2026-11-28.md`)

Required sections:
1. **Summary**
2. **Files changed**
3. **Evidence** (exact commands run + verbatim output summaries)
4. **Not done**
5. **Risks**
6. **Questions for human**
