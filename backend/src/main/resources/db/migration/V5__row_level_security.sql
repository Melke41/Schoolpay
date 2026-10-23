-- V5__row_level_security.sql
-- Phase 11 Step 4: Defense-in-depth PostgreSQL Row-Level Security (RLS)
--
-- ARCHITECTURAL NO-OP GUARANTEE FOR PRODUCTION:
-- In PostgreSQL, table owners (e.g. the default 'postgres' user used in Supabase)
-- and superusers automatically bypass Row Level Security on tables where RLS is enabled,
-- unless 'ALTER TABLE ... FORCE ROW LEVEL SECURITY' is explicitly executed.
-- We intentionally do NOT use FORCE ROW LEVEL SECURITY.
-- Therefore, this migration is 100% behaviourally a NO-OP for the existing production
-- database connection ('postgres'). It only restricts connections that explicitly connect
-- as the restricted 'schoolpay_app' application role.

-- 1. Create restricted application role (if not exists)
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'schoolpay_app') THEN
        CREATE ROLE schoolpay_app WITH NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
    END IF;
END
$$;

-- 2. Grant necessary DML privileges to schoolpay_app on public schema
GRANT USAGE ON SCHEMA public TO schoolpay_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO schoolpay_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO schoolpay_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO schoolpay_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO schoolpay_app;

-- 3. Enable Row-Level Security on tenant tables (without FORCE)
ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE fee_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE reminder_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE import_jobs ENABLE ROW LEVEL SECURITY;

-- 4. Create fail-closed policies with super-admin/system bypass
-- Condition:
-- - If app.bypass_rls = 'on', allow all rows (system background jobs & super admin)
-- - If app.current_school_id matches school_id, allow that tenant's rows
-- - If neither is satisfied (or settings are missing/null), reject all rows (fail closed)

-- Students Policy
DROP POLICY IF EXISTS tenant_isolation_students ON students;
CREATE POLICY tenant_isolation_students ON students
    FOR ALL
    TO schoolpay_app
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR (
            NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
            AND school_id = NULLIF(current_setting('app.current_school_id', true), '')::bigint
        )
    )
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR (
            NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
            AND school_id = NULLIF(current_setting('app.current_school_id', true), '')::bigint
        )
    );

-- Fee Types Policy
DROP POLICY IF EXISTS tenant_isolation_fee_types ON fee_types;
CREATE POLICY tenant_isolation_fee_types ON fee_types
    FOR ALL
    TO schoolpay_app
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR (
            NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
            AND school_id = NULLIF(current_setting('app.current_school_id', true), '')::bigint
        )
    )
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR (
            NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
            AND school_id = NULLIF(current_setting('app.current_school_id', true), '')::bigint
        )
    );

-- Payments Policy
DROP POLICY IF EXISTS tenant_isolation_payments ON payments;
CREATE POLICY tenant_isolation_payments ON payments
    FOR ALL
    TO schoolpay_app
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR (
            NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
            AND school_id = NULLIF(current_setting('app.current_school_id', true), '')::bigint
        )
    )
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR (
            NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
            AND school_id = NULLIF(current_setting('app.current_school_id', true), '')::bigint
        )
    );

-- Subscriptions Policy
DROP POLICY IF EXISTS tenant_isolation_subscriptions ON subscriptions;
CREATE POLICY tenant_isolation_subscriptions ON subscriptions
    FOR ALL
    TO schoolpay_app
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR (
            NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
            AND school_id = NULLIF(current_setting('app.current_school_id', true), '')::bigint
        )
    )
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR (
            NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
            AND school_id = NULLIF(current_setting('app.current_school_id', true), '')::bigint
        )
    );

-- Notifications Policy
DROP POLICY IF EXISTS tenant_isolation_notifications ON notifications;
CREATE POLICY tenant_isolation_notifications ON notifications
    FOR ALL
    TO schoolpay_app
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR (
            NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
            AND school_id = NULLIF(current_setting('app.current_school_id', true), '')::bigint
        )
    )
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR (
            NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
            AND school_id = NULLIF(current_setting('app.current_school_id', true), '')::bigint
        )
    );

-- Reminder Logs Policy
DROP POLICY IF EXISTS tenant_isolation_reminder_logs ON reminder_logs;
CREATE POLICY tenant_isolation_reminder_logs ON reminder_logs
    FOR ALL
    TO schoolpay_app
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR (
            NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
            AND school_id = NULLIF(current_setting('app.current_school_id', true), '')::bigint
        )
    )
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR (
            NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
            AND school_id = NULLIF(current_setting('app.current_school_id', true), '')::bigint
        )
    );

-- Audit Logs Policy
DROP POLICY IF EXISTS tenant_isolation_audit_logs ON audit_logs;
CREATE POLICY tenant_isolation_audit_logs ON audit_logs
    FOR ALL
    TO schoolpay_app
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR (
            NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
            AND school_id = NULLIF(current_setting('app.current_school_id', true), '')::bigint
        )
    )
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR (
            NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
            AND school_id = NULLIF(current_setting('app.current_school_id', true), '')::bigint
        )
    );

-- Import Jobs Policy
DROP POLICY IF EXISTS tenant_isolation_import_jobs ON import_jobs;
CREATE POLICY tenant_isolation_import_jobs ON import_jobs
    FOR ALL
    TO schoolpay_app
    USING (
        current_setting('app.bypass_rls', true) = 'on'
        OR (
            NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
            AND school_id = NULLIF(current_setting('app.current_school_id', true), '')::bigint
        )
    )
    WITH CHECK (
        current_setting('app.bypass_rls', true) = 'on'
        OR (
            NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
            AND school_id = NULLIF(current_setting('app.current_school_id', true), '')::bigint
        )
    );
