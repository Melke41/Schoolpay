-- V11__step6c_hardening_and_integrity.sql
-- Phase 11 Step 6C hardening:
-- 1. Partial unique index on charge_adjustments(charge_id) WHERE type = 'LATE_FEE'
-- 2. Check constraints on school_payment_settings sibling & partial payment columns
-- 3. Transition ON DELETE CASCADE to ON DELETE RESTRICT for financial ledger tables
-- 4. Guarded ALTER ROLE schoolpay_app NOLOGIN

-- 1. Partial unique index ensuring at most one LATE_FEE adjustment per student charge
CREATE UNIQUE INDEX IF NOT EXISTS uq_charge_adjustments_charge_late_fee
    ON charge_adjustments (charge_id)
    WHERE type = 'LATE_FEE';

-- 2. Check constraints on school_payment_settings percentages and rules
ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_sps_sibling_2nd_percent
    CHECK (sibling_2nd_percent IS NULL OR (sibling_2nd_percent >= 0 AND sibling_2nd_percent <= 100)),
    ADD CONSTRAINT chk_sps_sibling_3rd_plus_percent
    CHECK (sibling_3rd_plus_percent IS NULL OR (sibling_3rd_plus_percent >= 0 AND sibling_3rd_plus_percent <= 100)),
    ADD CONSTRAINT chk_sps_sibling_4th_plus_percent
    CHECK (sibling_4th_plus_percent IS NULL OR (sibling_4th_plus_percent >= 0 AND sibling_4th_plus_percent <= 100)),
    ADD CONSTRAINT chk_sps_staff_child_default_percent
    CHECK (staff_child_default_percent IS NULL OR (staff_child_default_percent >= 0 AND staff_child_default_percent <= 100)),
    ADD CONSTRAINT chk_sps_min_partial_amount
    CHECK (min_partial_amount IS NULL OR min_partial_amount >= 0),
    ADD CONSTRAINT chk_sps_sibling_ordering
    CHECK (sibling_ordering IS NULL OR sibling_ordering IN ('OLDEST_FIRST', 'YOUNGEST_FIRST', 'HIGHEST_GRADE_FIRST'));

-- 3. Change ON DELETE CASCADE to ON DELETE RESTRICT on financial ledger tables

-- 3a. student_charges: school_id, student_id, fee_type_id
ALTER TABLE student_charges
    DROP CONSTRAINT IF EXISTS student_charges_school_id_fkey,
    DROP CONSTRAINT IF EXISTS student_charges_student_id_fkey,
    DROP CONSTRAINT IF EXISTS student_charges_fee_type_id_fkey;

ALTER TABLE student_charges
    ADD CONSTRAINT student_charges_school_id_fkey
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT,
    ADD CONSTRAINT student_charges_student_id_fkey
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT,
    ADD CONSTRAINT student_charges_fee_type_id_fkey
    FOREIGN KEY (fee_type_id) REFERENCES fee_types(id) ON DELETE RESTRICT;

-- 3b. charge_adjustments: charge_id
ALTER TABLE charge_adjustments
    DROP CONSTRAINT IF EXISTS charge_adjustments_charge_id_fkey;

ALTER TABLE charge_adjustments
    ADD CONSTRAINT charge_adjustments_charge_id_fkey
    FOREIGN KEY (charge_id) REFERENCES student_charges(id) ON DELETE RESTRICT;

-- 3c. platform_fee_ledger: school_id, payment_id
ALTER TABLE platform_fee_ledger
    DROP CONSTRAINT IF EXISTS platform_fee_ledger_school_id_fkey,
    DROP CONSTRAINT IF EXISTS platform_fee_ledger_payment_id_fkey;

ALTER TABLE platform_fee_ledger
    ADD CONSTRAINT platform_fee_ledger_school_id_fkey
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE RESTRICT,
    ADD CONSTRAINT platform_fee_ledger_payment_id_fkey
    FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE RESTRICT;

-- 4. Guarded ALTER ROLE to ensure schoolpay_app is strictly NOLOGIN
DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'schoolpay_app') THEN
        ALTER ROLE schoolpay_app NOLOGIN;
    END IF;
END $$;
