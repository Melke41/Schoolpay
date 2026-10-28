-- V10__constraints_and_column_alignment.sql
-- Column alignment and comprehensive constraint hardening for Step 6C.

-- 1. Align school_payment_settings column name: due_day_of_month -> due_date_day_of_month
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'school_payment_settings' AND column_name = 'due_day_of_month'
    ) THEN
        ALTER TABLE school_payment_settings RENAME COLUMN due_day_of_month TO due_date_day_of_month;
    END IF;
END $$;

-- 2. Due date day of month constraint (1-28 limit for calendar safety)
ALTER TABLE school_payment_settings
    DROP CONSTRAINT IF EXISTS chk_sps_due_day_of_month,
    DROP CONSTRAINT IF EXISTS chk_sps_due_date_day_of_month;

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_due_date_day_of_month
    CHECK (due_date_day_of_month IS NULL OR (due_date_day_of_month BETWEEN 1 AND 28));

-- 3. Due date day required when due_dates_enabled is true
ALTER TABLE school_payment_settings
    DROP CONSTRAINT IF EXISTS chk_sps_due_dates_enabled_due_day;

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_due_dates_enabled_due_day
    CHECK (NOT due_dates_enabled OR due_date_day_of_month IS NOT NULL);

-- 4. Late fee & Early discount require due_dates_enabled
ALTER TABLE school_payment_settings
    DROP CONSTRAINT IF EXISTS chk_sps_late_fee_requires_due_dates,
    DROP CONSTRAINT IF EXISTS chk_sps_early_discount_requires_due_dates;

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_late_fee_requires_due_dates
    CHECK (NOT late_fee_enabled OR due_dates_enabled);

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_early_discount_requires_due_dates
    CHECK (NOT early_discount_enabled OR due_dates_enabled);

-- 5. Late fee configuration validation
ALTER TABLE school_payment_settings
    DROP CONSTRAINT IF EXISTS chk_sps_late_fee_config;

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_late_fee_config
    CHECK (NOT late_fee_enabled OR (late_fee_type = 'FLAT' AND late_fee_flat_amount IS NOT NULL) OR (late_fee_type = 'PERCENT' AND late_fee_percent IS NOT NULL));

-- 6. Platform fee min <= max constraint on school_fee_settings
ALTER TABLE school_fee_settings
    DROP CONSTRAINT IF EXISTS chk_school_fee_settings_min_max;

ALTER TABLE school_fee_settings
    ADD CONSTRAINT chk_school_fee_settings_min_max
    CHECK (fee_min_amount IS NULL OR fee_max_amount IS NULL OR fee_min_amount <= fee_max_amount);

-- 7. Payment amounts non-negative constraints
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_payments_early_discount_amount') THEN
        ALTER TABLE payments ADD CONSTRAINT chk_payments_early_discount_amount CHECK (early_discount_amount >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_payments_platform_fee_amount') THEN
        ALTER TABLE payments ADD CONSTRAINT chk_payments_platform_fee_amount CHECK (platform_fee_amount >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_payments_gross_amount') THEN
        ALTER TABLE payments ADD CONSTRAINT chk_payments_gross_amount CHECK (gross_amount >= 0);
    END IF;
END $$;

-- 8. Ensure schoolpay_app has full DML permissions on platform_fee_ledger
DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'schoolpay_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON platform_fee_ledger TO schoolpay_app;
        GRANT USAGE, SELECT ON SEQUENCE platform_fee_ledger_id_seq TO schoolpay_app;
    END IF;
END $$;
