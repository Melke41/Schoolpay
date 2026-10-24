-- V7__partial_payments_discounts_and_siblings.sql
-- Phase 11 Step 6B: Partial payments, discounts, sibling rules, and charge adjustments

-- 1. Ensure columns and constraints on student_charges
ALTER TABLE student_charges ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00;
ALTER TABLE student_charges ADD COLUMN IF NOT EXISTS late_fee_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00;
ALTER TABLE student_charges ADD COLUMN IF NOT EXISTS amount_due NUMERIC(12, 2);
UPDATE student_charges
SET amount_due = base_amount - discount_amount + late_fee_amount
WHERE amount_due IS NULL;
ALTER TABLE student_charges ALTER COLUMN amount_due SET NOT NULL;
ALTER TABLE student_charges ADD COLUMN IF NOT EXISTS due_date DATE;
ALTER TABLE student_charges ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE student_charges ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- 2. Create charge_adjustments table
CREATE TABLE IF NOT EXISTS charge_adjustments (
    id BIGSERIAL PRIMARY KEY,
    school_id BIGINT NOT NULL REFERENCES schools(id) ON DELETE RESTRICT,
    charge_id BIGINT NOT NULL REFERENCES student_charges(id) ON DELETE CASCADE,
    type VARCHAR(30) NOT NULL,
    amount NUMERIC(12, 2) NOT NULL,
    source VARCHAR(30) NOT NULL,
    reason_code VARCHAR(50),
    note VARCHAR(200),
    actor_admin_id BIGINT REFERENCES admins(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_charge_adjustments_type CHECK (type IN ('DISCOUNT', 'LATE_FEE', 'WAIVER')),
    CONSTRAINT chk_charge_adjustments_source CHECK (source IN ('SIBLING_RULE', 'STUDENT_DISCOUNT', 'ADMIN_MANUAL', 'SYSTEM')),
    CONSTRAINT chk_charge_adjustments_amount CHECK (amount >= 0)
);

CREATE INDEX IF NOT EXISTS idx_charge_adjustments_charge_id ON charge_adjustments(charge_id);
CREATE INDEX IF NOT EXISTS idx_charge_adjustments_school_id ON charge_adjustments(school_id);

-- 3. Create student_discounts table
CREATE TABLE IF NOT EXISTS student_discounts (
    id BIGSERIAL PRIMARY KEY,
    school_id BIGINT NOT NULL REFERENCES schools(id) ON DELETE RESTRICT,
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    fee_type_id BIGINT REFERENCES fee_types(id) ON DELETE SET NULL,
    discount_type VARCHAR(20) NOT NULL,
    value NUMERIC(12, 2) NOT NULL,
    reason_code VARCHAR(50) NOT NULL,
    note VARCHAR(200),
    start_month INT NOT NULL,
    start_year INT NOT NULL,
    end_month INT,
    end_year INT,
    active BOOLEAN NOT NULL DEFAULT true,
    created_by_admin_id BIGINT REFERENCES admins(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
    ended_at TIMESTAMP WITHOUT TIME ZONE,
    CONSTRAINT chk_student_discounts_type CHECK (discount_type IN ('PERCENT', 'FIXED')),
    CONSTRAINT chk_student_discounts_value CHECK (value > 0),
    CONSTRAINT chk_student_discounts_reason CHECK (reason_code IN ('SCHOLARSHIP', 'STAFF_CHILD', 'HARDSHIP', 'OTHER')),
    CONSTRAINT chk_student_discounts_start_month CHECK (start_month BETWEEN 1 AND 12),
    CONSTRAINT chk_student_discounts_start_year CHECK (start_year >= 2020),
    CONSTRAINT chk_student_discounts_end_month CHECK (end_month IS NULL OR (end_month BETWEEN 1 AND 12)),
    CONSTRAINT chk_student_discounts_end_year CHECK (end_year IS NULL OR (end_year >= 2020))
);

CREATE INDEX IF NOT EXISTS idx_student_discounts_student ON student_discounts(student_id);
CREATE INDEX IF NOT EXISTS idx_student_discounts_school ON student_discounts(school_id);

-- 4. Create school_payment_settings table
CREATE TABLE IF NOT EXISTS school_payment_settings (
    id BIGSERIAL PRIMARY KEY,
    school_id BIGINT NOT NULL UNIQUE REFERENCES schools(id) ON DELETE CASCADE,
    allow_partial_payments BOOLEAN NOT NULL DEFAULT false,
    min_partial_amount NUMERIC(12, 2),
    sibling_discount_enabled BOOLEAN NOT NULL DEFAULT false,
    sibling_2nd_percent NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    sibling_3rd_plus_percent NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    allow_discount_stacking BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_school_payment_settings_sibling_2nd CHECK (sibling_2nd_percent BETWEEN 0 AND 100),
    CONSTRAINT chk_school_payment_settings_sibling_3rd CHECK (sibling_3rd_plus_percent BETWEEN 0 AND 100)
);

CREATE INDEX IF NOT EXISTS idx_school_payment_settings_school ON school_payment_settings(school_id);

-- 5. Add exclude_from_sibling_discount to students table
ALTER TABLE students ADD COLUMN IF NOT EXISTS exclude_from_sibling_discount BOOLEAN NOT NULL DEFAULT false;

-- 6. Add applied_to_charge and unique partial index on payments.charge_id for status PENDING
ALTER TABLE payments ADD COLUMN IF NOT EXISTS applied_to_charge BOOLEAN NOT NULL DEFAULT false;
UPDATE payments SET applied_to_charge = true WHERE charge_id IS NOT NULL AND status IN ('PAID', 'SUCCESS');

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_unique_pending_charge ON payments (charge_id) WHERE status = 'PENDING';

-- 7. Enable Row-Level Security on new tables (Step 4 pattern)
ALTER TABLE charge_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_discounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_payment_settings ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'schoolpay_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON charge_adjustments TO schoolpay_app;
        GRANT USAGE, SELECT ON SEQUENCE charge_adjustments_id_seq TO schoolpay_app;

        GRANT SELECT, INSERT, UPDATE, DELETE ON student_discounts TO schoolpay_app;
        GRANT USAGE, SELECT ON SEQUENCE student_discounts_id_seq TO schoolpay_app;

        GRANT SELECT, INSERT, UPDATE, DELETE ON school_payment_settings TO schoolpay_app;
        GRANT USAGE, SELECT ON SEQUENCE school_payment_settings_id_seq TO schoolpay_app;

        -- Policy: charge_adjustments
        DROP POLICY IF EXISTS tenant_isolation_charge_adjustments ON charge_adjustments;
        CREATE POLICY tenant_isolation_charge_adjustments ON charge_adjustments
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

        -- Policy: student_discounts
        DROP POLICY IF EXISTS tenant_isolation_student_discounts ON student_discounts;
        CREATE POLICY tenant_isolation_student_discounts ON student_discounts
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

        -- Policy: school_payment_settings
        DROP POLICY IF EXISTS tenant_isolation_school_payment_settings ON school_payment_settings;
        CREATE POLICY tenant_isolation_school_payment_settings ON school_payment_settings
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
