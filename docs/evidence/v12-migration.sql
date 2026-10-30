-- V12__step6c_schema_corrections_and_rls_hardening.sql
-- Step 6C Schema Corrections, Precision Constraints, and RLS Hardening

-- 1. Ensure late_fee_* and early_discount_* columns are nullable when features are disabled
ALTER TABLE school_payment_settings
    ALTER COLUMN late_fee_type DROP NOT NULL,
    ALTER COLUMN late_fee_flat_amount DROP NOT NULL,
    ALTER COLUMN late_fee_percent DROP NOT NULL,
    ALTER COLUMN late_fee_max_amount DROP NOT NULL,
    ALTER COLUMN early_discount_percent DROP NOT NULL,
    ALTER COLUMN early_discount_days_before_due DROP NOT NULL;

-- 2. Drop existing late fee / early discount / percentage constraints to recreate strict versions
ALTER TABLE school_payment_settings
    DROP CONSTRAINT IF EXISTS chk_sps_late_fee_requires_due_dates,
    DROP CONSTRAINT IF EXISTS chk_sps_early_discount_requires_due_dates,
    DROP CONSTRAINT IF EXISTS chk_sps_late_fee_config,
    DROP CONSTRAINT IF EXISTS chk_sps_early_discount_config,
    DROP CONSTRAINT IF EXISTS chk_sps_late_fee_flat_amount,
    DROP CONSTRAINT IF EXISTS chk_sps_late_fee_percent,
    DROP CONSTRAINT IF EXISTS chk_sps_early_discount_percent,
    DROP CONSTRAINT IF EXISTS chk_sps_early_discount_days_before_due;

-- 3. Add strict enforcement check constraints on school_payment_settings
ALTER TABLE school_payment_settings
    -- Feature dependencies
    ADD CONSTRAINT chk_sps_late_fee_requires_due_dates
        CHECK (NOT late_fee_enabled OR due_dates_enabled = true),
    ADD CONSTRAINT chk_sps_early_discount_requires_due_dates
        CHECK (NOT early_discount_enabled OR due_dates_enabled = true),

    -- Late fee configuration:
    -- When disabled: type/flat/percent can be null.
    -- When enabled: type must be FLAT with flat > 0, or PERCENT with percent > 0 (and percent <= 100).
    ADD CONSTRAINT chk_sps_late_fee_config
        CHECK (
            NOT late_fee_enabled OR (
                (late_fee_type = 'FLAT' AND late_fee_flat_amount IS NOT NULL AND late_fee_flat_amount > 0)
                OR
                (late_fee_type = 'PERCENT' AND late_fee_percent IS NOT NULL AND late_fee_percent > 0 AND late_fee_percent <= 100)
            )
        ),

    -- Early discount configuration:
    -- When enabled: percent > 0 and <= 100, and days >= 1.
    ADD CONSTRAINT chk_sps_early_discount_config
        CHECK (
            NOT early_discount_enabled OR (
                early_discount_percent IS NOT NULL AND early_discount_percent > 0 AND early_discount_percent <= 100
                AND early_discount_days_before_due IS NOT NULL AND early_discount_days_before_due >= 1
            )
        ),

    -- General range checks when columns are present
    ADD CONSTRAINT chk_sps_late_fee_flat_amount
        CHECK (late_fee_flat_amount IS NULL OR late_fee_flat_amount > 0),
    ADD CONSTRAINT chk_sps_late_fee_percent
        CHECK (late_fee_percent IS NULL OR (late_fee_percent > 0 AND late_fee_percent <= 100)),
    ADD CONSTRAINT chk_sps_early_discount_percent
        CHECK (early_discount_percent IS NULL OR (early_discount_percent > 0 AND early_discount_percent <= 100)),
    ADD CONSTRAINT chk_sps_early_discount_days_before_due
        CHECK (early_discount_days_before_due IS NULL OR early_discount_days_before_due >= 1);

-- 4. Hardening school_fee_settings: fee_percent 0-10, min <= max
ALTER TABLE school_fee_settings
    DROP CONSTRAINT IF EXISTS chk_school_fee_settings_percent,
    DROP CONSTRAINT IF EXISTS chk_school_fee_settings_min_max;

ALTER TABLE school_fee_settings
    ADD CONSTRAINT chk_school_fee_settings_percent
        CHECK (fee_percent >= 0 AND fee_percent <= 10),
    ADD CONSTRAINT chk_school_fee_settings_min_max
        CHECK (fee_min_amount IS NULL OR fee_max_amount IS NULL OR fee_min_amount <= fee_max_amount);

-- 5. Foreign Key ON DELETE RESTRICT hardening with prior DROP CONSTRAINT
-- 5a. payments.charge_id -> student_charges(id) ON DELETE RESTRICT
ALTER TABLE payments
    DROP CONSTRAINT IF EXISTS fk_payments_charge;

ALTER TABLE payments
    ADD CONSTRAINT fk_payments_charge
    FOREIGN KEY (charge_id) REFERENCES student_charges(id) ON DELETE RESTRICT;

-- 5b. student_charges: fee_type_id, school_id
ALTER TABLE student_charges
    DROP CONSTRAINT IF EXISTS student_charges_fee_type_id_fkey,
    DROP CONSTRAINT IF EXISTS student_charges_school_id_fkey;

ALTER TABLE student_charges
    ADD CONSTRAINT student_charges_fee_type_id_fkey
    FOREIGN KEY (fee_type_id) REFERENCES fee_types(id) ON DELETE RESTRICT,
    ADD CONSTRAINT student_charges_school_id_fkey
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT;

-- 5c. platform_fee_ledger: school_id
ALTER TABLE platform_fee_ledger
    DROP CONSTRAINT IF EXISTS platform_fee_ledger_school_id_fkey;

ALTER TABLE platform_fee_ledger
    ADD CONSTRAINT platform_fee_ledger_school_id_fkey
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT;

-- 6. Comprehensive Row Level Security (RLS) & Grant Verification for school_fee_settings & platform_fee_ledger
ALTER TABLE school_fee_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_fee_ledger ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'schoolpay_app') THEN
        -- Grants on school_fee_settings
        GRANT SELECT, INSERT, UPDATE, DELETE ON school_fee_settings TO schoolpay_app;
        GRANT USAGE, SELECT ON SEQUENCE school_fee_settings_id_seq TO schoolpay_app;

        -- Grants on platform_fee_ledger
        GRANT SELECT, INSERT, UPDATE, DELETE ON platform_fee_ledger TO schoolpay_app;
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
END $$;
