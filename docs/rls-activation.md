# Supabase PostgreSQL Row-Level Security (RLS) Activation & Rollback Guide

> [!WARNING]
> **DO NOT EXECUTE AUTOMATICALLY**.
> This guide is an operator manual for activating database-level Row-Level Security (RLS) on production Supabase.
> RLS is currently **inactive** by default (`app.rls.enabled=false`, connecting as `postgres`).
> Follow these steps only when you decide to activate database-level tenant isolation.

---

## 1. Architectural Overview & Pooler Caveats

- **Why RLS is Inactive Today**: Flyway migration `V5__row_level_security.sql` and `V6__student_charges_ledger.sql` create policies applied to the `schoolpay_app` role. Because production connects as `postgres` (table owner/superuser) without `FORCE ROW LEVEL SECURITY`, the policies are 100% a no-op for existing production traffic.
- **Protected School-Scoped Tables**:
  - `students`, `fee_types`, `payments`, `subscriptions`, `notifications`, `reminder_logs`, `audit_logs`, `import_jobs`, `student_charges`.
  - All protected tables are asserted by automated test `RowLevelSecurityIT.allSchoolScopedTablesHaveRlsPolicyAndGrants()`.
- **Connection Pooler Mode (CRITICAL)**:
  - Supabase offers two connection pooler ports:
    - **Session Mode (Port 5432)**: Dedicated session per connection. Supports all session variables.
    - **Transaction Mode (Port 6543)**: Reuses connections across requests.
  - `TenantSessionAspect` issues `SELECT set_config('app.current_school_id', :schoolId, true)` with the 3rd parameter set to `true` (**transaction-local**). This ensures that the setting automatically resets at `COMMIT` or `ROLLBACK`, making it compatible with transaction poolers.
  - **Pre-check**: Verify your Supabase pooler behavior before switching production traffic.

---

## 2. Activation Procedure (Step-by-Step)

### Step 2.1: Create Application Login Role in Supabase SQL Editor
Run the following in the Supabase Dashboard SQL Editor:

```sql
-- 1. Set a secure password for schoolpay_app
ALTER ROLE schoolpay_app WITH LOGIN PASSWORD 'YOUR_STRONG_RANDOM_PASSWORD_HERE';

-- 2. Grant connect privileges
GRANT CONNECT ON DATABASE postgres TO schoolpay_app;
GRANT USAGE ON SCHEMA public TO schoolpay_app;

-- 3. Verify permissions
SELECT rolname, rolcanlogin, rolsuper, rolbypassrls 
FROM pg_roles 
WHERE rolname = 'schoolpay_app';
-- Expected: rolcanlogin = true, rolsuper = false, rolbypassrls = false
```

### Step 2.2: Update Environment Variables on Hosting Platform (e.g. Render/Railway/Fly.io)
Set the following environment variables on the backend service:

```bash
# 1. Switch DB user from postgres to restricted application role
DB_USERNAME=schoolpay_app
DB_PASSWORD=YOUR_STRONG_RANDOM_PASSWORD_HERE

# 2. Enable Spring RLS session aspect
APP_RLS_ENABLED=true
```

### Step 2.3: Restart Backend Service
Redeploy or restart the backend container.

---

## 3. Verification Steps

1. **Verify Normal School Flow**:
   - Log in as a School Admin on the frontend.
   - Load Dashboard, Students list, Payments list, and Reports.
   - Verify all records belonging to the school load normally.

2. **Verify Cross-Tenant Attack Rejection at DB Layer**:
   - Run a direct query using the database client as `schoolpay_app`:
     ```sql
     SET ROLE schoolpay_app;
     -- With no setting:
     SELECT COUNT(*) FROM students; -- MUST return 0 (fail closed)

     -- With School 1 setting:
     SELECT set_config('app.current_school_id', '1', true);
     SELECT COUNT(*) FROM students; -- Returns only School 1 students
     ```

3. **Verify Super Admin Access**:
   - Log in as Super Admin.
   - Load `/api/superadmin/schools` and `/api/superadmin/subscriptions`.
   - Verify Super Admin can view all schools (aspect sets `app.bypass_rls = 'on'`).

---

## 4. Rollback Procedure (< 5 Minutes)

If any unexpected query failures, pooler issues, or permission errors occur:

### Step 4.1: Revert Environment Variables
Revert the environment variables back to standard `postgres` connection:

```bash
DB_USERNAME=postgres
DB_PASSWORD=YOUR_ORIGINAL_POSTGRES_PASSWORD
APP_RLS_ENABLED=false
```

### Step 4.2: Restart Backend Service
Restart the backend service. Since `postgres` automatically bypasses RLS and `app.rls.enabled` is false, database behavior returns immediately to pre-activation state in under 2 minutes.

### Step 4.3 (Optional): Disable Login on `schoolpay_app`
In Supabase SQL editor:
```sql
ALTER ROLE schoolpay_app WITH NOLOGIN;
```
