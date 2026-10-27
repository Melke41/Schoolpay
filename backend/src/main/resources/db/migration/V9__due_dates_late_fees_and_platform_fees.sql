-- V9__due_dates_late_fees_and_platform_fees.sql
-- Phase 11 Step 6C: Due dates, late fees, early-payment discount, and platform fee ledger

-- 1. Extend school_payment_settings with due date, late fee, and early discount columns
ALTER TABLE school_payment_settings
    ADD COLUMN IF NOT EXISTS due_dates_enabled BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS due_day_of_month INT,
    ADD COLUMN IF NOT EXISTS grace_period_days INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS late_fee_enabled BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS late_fee_type VARCHAR(20),
    ADD COLUMN IF NOT EXISTS late_fee_flat_amount NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS late_fee_percent NUMERIC(5, 2),
    ADD COLUMN IF NOT EXISTS late_fee_max_amount NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS late_fee_categories VARCHAR(255) NOT NULL DEFAULT 'TUITION',
    ADD COLUMN IF NOT EXISTS early_discount_enabled BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS early_discount_percent NUMERIC(5, 2),
    ADD COLUMN IF NOT EXISTS early_discount_days_before_due INT,
    ADD COLUMN IF NOT EXISTS reminder_days_before_due INT NOT NULL DEFAULT 0;

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_due_day_of_month
    CHECK (due_day_of_month IS NULL OR (due_day_of_month BETWEEN 1 AND 31));

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_grace_period_days
    CHECK (grace_period_days BETWEEN 0 AND 60);

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_late_fee_type
    CHECK (late_fee_type IS NULL OR (late_fee_type IN ('FLAT', 'PERCENT')));

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_late_fee_flat_amount
    CHECK (late_fee_flat_amount IS NULL OR (late_fee_flat_amount >= 0));

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_late_fee_percent
    CHECK (late_fee_percent IS NULL OR (late_fee_percent BETWEEN 0 AND 100));

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_late_fee_max_amount
    CHECK (late_fee_max_amount IS NULL OR (late_fee_max_amount >= 0));

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_early_discount_percent
    CHECK (early_discount_percent IS NULL OR (early_discount_percent BETWEEN 0 AND 100));

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_early_discount_days_before_due
    CHECK (early_discount_days_before_due IS NULL OR (early_discount_days_before_due >= 1));

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_reminder_days_before_due
    CHECK (reminder_days_before_due >= 0);

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_due_dates_enabled_due_day
    CHECK (NOT due_dates_enabled OR due_day_of_month IS NOT NULL);

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_late_fee_requires_due_dates
    CHECK (NOT late_fee_enabled OR due_dates_enabled);

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_early_discount_requires_due_dates
    CHECK (NOT early_discount_enabled OR due_dates_enabled);

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_late_fee_config
    CHECK (
        NOT late_fee_enabled OR (
            late_fee_type IS NOT NULL AND (
                (late_fee_type = 'FLAT' AND late_fee_flat_amount IS NOT NULL) OR
                (late_fee_type = 'PERCENT' AND late_fee_percent IS NOT NULL)
            )
        )
    );

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_early_discount_config
    CHECK (
        NOT early_discount_enabled OR (
            early_discount_percent IS NOT NULL AND early_discount_days_before_due IS NOT NULL
        )
    );

-- 2. Add reminder_sent_at to student_charges for pre-due notification tracking
ALTER TABLE student_charges
    ADD COLUMN IF NOT EXISTS reminder_sent_at TIMESTAMP WITHOUT TIME ZONE;

-- 3. Update charge_adjustments type and source check constraints
ALTER TABLE charge_adjustments
    DROP CONSTRAINT IF EXISTS chk_charge_adjustments_type;
ALTER TABLE charge_adjustments
    ADD CONSTRAINT chk_charge_adjustments_type
    CHECK (type IN ('DISCOUNT', 'LATE_FEE', 'WAIVER', 'LATE_FEE_WAIVER'));

ALTER TABLE charge_adjustments
    DROP CONSTRAINT IF EXISTS chk_charge_adjustments_source;
ALTER TABLE charge_adjustments
    ADD CONSTRAINT chk_charge_adjustments_source
    CHECK (source IN ('SIBLING_RULE', 'STUDENT_DISCOUNT', 'ADMIN_MANUAL', 'SYSTEM', 'LATE_FEE_JOB', 'EARLY_PAYMENT', 'ADMIN_WAIVE'));

-- 4. Extend payments with early discount, platform fee, and snapshot columns
ALTER TABLE payments
    ADD COLUMN IF NOT EXISTS early_discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS platform_fee_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS gross_amount NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS fee_mode_snapshot VARCHAR(30),
    ADD COLUMN IF NOT EXISTS fee_percent_snapshot NUMERIC(5, 2),
    ADD COLUMN IF NOT EXISTS fee_flat_snapshot NUMERIC(12, 2);

-- Backfill gross_amount for existing payments to equal amount
UPDATE payments
SET gross_amount = amount
WHERE gross_amount IS NULL;

ALTER TABLE payments
    ALTER COLUMN gross_amount SET NOT NULL;

-- 5. Create school_fee_settings table (super admin managed)
CREATE TABLE IF NOT EXISTS school_fee_settings (
    id BIGSERIAL PRIMARY KEY,
    school_id BIGINT NOT NULL UNIQUE REFERENCES schools(id) ON DELETE CASCADE,
    platform_fee_mode VARCHAR(30) NOT NULL DEFAULT 'NONE',
    fee_percent NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    fee_flat_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    fee_min_amount NUMERIC(12, 2),
    fee_max_amount NUMERIC(12, 2),
    updated_by_admin_id BIGINT REFERENCES admins(id) ON DELETE SET NULL,
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_school_fee_settings_mode CHECK (platform_fee_mode IN ('NONE', 'ADDED_TO_PARENT', 'DEDUCTED_FROM_SCHOOL')),
    CONSTRAINT chk_school_fee_settings_percent CHECK (fee_percent BETWEEN 0 AND 10),
    CONSTRAINT chk_school_fee_settings_flat CHECK (fee_flat_amount >= 0),
    CONSTRAINT chk_school_fee_settings_min CHECK (fee_min_amount IS NULL OR fee_min_amount >= 0),
    CONSTRAINT chk_school_fee_settings_max CHECK (fee_max_amount IS NULL OR fee_max_amount >= 0)
);

CREATE INDEX IF NOT EXISTS idx_school_fee_settings_school ON school_fee_settings(school_id);

-- 6. Create platform_fee_ledger table (append-only ledger)
CREATE TABLE IF NOT EXISTS platform_fee_ledger (
    id BIGSERIAL PRIMARY KEY,
    school_id BIGINT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    payment_id BIGINT NOT NULL UNIQUE REFERENCES payments(id) ON DELETE CASCADE,
    fee_amount NUMERIC(12, 2) NOT NULL,
    mode VARCHAR(30) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ACCRUED',
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
    voided_at TIMESTAMP WITHOUT TIME ZONE,
    CONSTRAINT chk_platform_fee_ledger_amount CHECK (fee_amount >= 0),
    CONSTRAINT chk_platform_fee_ledger_mode CHECK (mode IN ('NONE', 'ADDED_TO_PARENT', 'DEDUCTED_FROM_SCHOOL')),
    CONSTRAINT chk_platform_fee_ledger_status CHECK (status IN ('ACCRUED', 'VOIDED'))
);

CREATE INDEX IF NOT EXISTS idx_platform_fee_ledger_school_created ON platform_fee_ledger(school_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_platform_fee_ledger_payment ON platform_fee_ledger(payment_id);

-- 7. Enable Row-Level Security on new tables (Step 4 pattern)
ALTER TABLE school_fee_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_fee_ledger ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'schoolpay_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON school_fee_settings TO schoolpay_app;
        GRANT USAGE, SELECT ON SEQUENCE school_fee_settings_id_seq TO schoolpay_app;

        GRANT SELECT, INSERT, UPDATE ON platform_fee_ledger TO schoolpay_app;
        GRANT USAGE, SELECT ON SEQUENCE platform_fee_ledger_id_seq TO schoolpay_app;

        -- Policy: school_fee_settings
        DROP POLICY IF EXISTS tenant_isolation_school_fee_settings ON school_fee_settings;
        CREATE POLICY tenant_isolation_school_fee_settings ON school_fee_settings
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

        -- Policy: platform_fee_ledger
        DROP POLICY IF EXISTS tenant_isolation_platform_fee_ledger ON platform_fee_ledger;
        CREATE POLICY tenant_isolation_platform_fee_ledger ON platform_fee_ledger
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
    END IF;
END
$$;
