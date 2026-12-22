# School isolation and database deployment

## Scope in V23

SchoolPay enables `app.rls.enabled=true` by default. The transaction interceptor runs at order 0. Inside it, `TenantSessionAspect` reads the authenticated school from Spring Security and applies `SET LOCAL ROLE schoolpay_app`, a transaction-local school ID and a disabled bypass flag. A missing school ID, missing transaction or failed role switch stops the operation. The school security controller explicitly applies the same scope for reads and changes.

This covers proxied transactional school service calls. Direct repository calls without that boundary, self-invocations that start no transaction, parents spanning schools, unauthenticated provider events, platform staff and scheduled jobs still need explicit scoping and separate runtime privilege design. Keep school predicates in application code. A role that owns the tables or has BYPASSRLS can see records outside the protected transactions. The platform Security page reports that condition.

## Staging procedure

1. Use an isolated copy with synthetic data. Retain a verified pre-upgrade backup and keep collections paused.
2. Have the migration operator apply Flyway through V23. Separate that identity from the runtime identity. Keep `schoolpay_app` as a restricted NOLOGIN role. The runtime must be able to switch to it inside a transaction. Verify the hosting provider and connection pool support transaction-local role changes.
3. Confirm the restricted role is neither a superuser nor a table owner and lacks BYPASSRLS. Review effective grants, including inherited grants. The correction ledger and school security events allow select and insert only. The school role can read the staff factor confirmation flag and admin ID only.
4. Exercise directors, accountants, cashiers, guardians with students at two schools, platform staff, reconciliation and receipt workers on the deployment pool. Include consecutive requests from different schools, rollback and failed writes. Check the selected school and restricted role expire at transaction end.
5. Require successful evidence for every path before processing personal data. Do not switch the entire datasource to the school role. Parent and system contexts have different data needs.
6. If the role switch or policies fail, pause collection, preserve evidence and repair the grants on staging. Roll back the application and database together from a tested snapshot where necessary. Keep credential and session invalidation in effect. Reconcile any provider activity since the snapshot before resuming.

## Evidence

The automated suite includes PostgreSQL policy and grant checks, school-boundary tests, staff access transitions, and a school-scoped correction workflow. It cannot certify the effective privileges of a hosted database. Record the deployed database role, pool mode, migration version and operator verification in the release record.
