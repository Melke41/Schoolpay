# School isolation and database deployment

## Coverage from V26

Keep `app.rls.enabled=true`. Spring transaction advice runs first (order 0). Inside the transaction, `TenantSessionAspect` selects a role and ID from authenticated JWT details, clears the other ID and disables the legacy bypass flag. Missing IDs and failed role switches stop the scoped operation. PostgreSQL discards the settings on commit or rollback.

* Proxied transactional school service calls use `schoolpay_app`. The school security controller explicitly applies the same scope. A restrictive policy enforces the school ID even when the legacy bypass flag is set. Staff can see their school's staff and parents linked by student ID relationship or guardian phone. They can revoke related sessions through a limited set of refresh-token columns. School staff cannot read the token secret through this role.
* Read-only transactions on `ParentService` use `schoolpay_guardian`. A guardian can see their own active account, active children linked by both parent ID and phone, the associated schools and fee types, and those children's charges and payments. Cash receipts identify the recorder as “School office” because this role lacks access to staff records.
* Parent writes and fee-status operations that may write, direct repository calls outside these boundaries, self-invocations without a transaction, provider callbacks, platform operations and scheduled jobs require separate authorization and runtime privilege design. Keep application predicates and identity checks. These role switches guard against missing filters. A compromised database login capable of selecting its own tenant ID or resetting its role remains a risk.

## Staging procedure

1. Keep collections paused. Retain a verified backup and use synthetic data on an isolated PostgreSQL cluster. For a schema restore, pre-create both cluster roles as unprivileged NOLOGIN roles before restoring policies. For migrations, Flyway creates missing roles through V5 and V26 if its operator has sufficient privileges. The two roles must have no role memberships, no ownership in public, no superuser, no BYPASSRLS and no database or role creation privileges. Review pre-existing grants on shared clusters.
2. Use a separate migration identity. The runtime must be able to switch to each role without inheriting both roles' privileges. On PostgreSQL 16+, a DBA can grant `GRANT schoolpay_app, schoolpay_guardian TO schoolpay_runtime WITH INHERIT FALSE, SET TRUE;` replacing the runtime name. This grant alone does not provision the unscoped operations above. The current system still requires a privilege review of those paths before deployment. Never use either scope role as the sole datasource identity.
3. From a fresh runtime connection, run the following through the deployment pool with stop-on-error enabled. Check that the initial login is unprivileged and owns no application tables. Each scoped count must be zero, and each transaction end must restore the original role.

```sql
SELECT current_user, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb
FROM pg_roles WHERE rolname = current_user;
SELECT tablename FROM pg_tables WHERE schemaname='public' AND tableowner=current_user;
BEGIN;
SET LOCAL ROLE schoolpay_app;
SELECT set_config('app.current_school_id','',true), set_config('app.bypass_rls','on',true);
SELECT current_user, count(*) FROM students;
ROLLBACK;
SELECT current_user;
BEGIN;
SET LOCAL ROLE schoolpay_guardian;
SELECT set_config('app.current_guardian_id','',true);
SELECT current_user, count(*) FROM students;
COMMIT;
SELECT current_user;
```

4. Exercise staff profile changes, guardian unlink and session revocation, children in two schools, reconciliation and receipt processing. Test consecutive requests from different schools, rollbacks and failed writes. Review effective privileges for every new table. V5 defaults grant DML to the school role, so each migration introducing sensitive data must explicitly revoke excess grants and include policies where appropriate.
5. Record migration version, runtime identity, pool mode and test evidence. Block personal data until all paths pass. If a role or policy fails, pause collection and fix the grants in staging. Restore the application and database together from a verified snapshot if necessary, preserve credential and session revocations, and reconcile provider activity since that snapshot.
