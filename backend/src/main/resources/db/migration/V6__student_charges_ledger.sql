-- V6__student_charges_ledger.sql
-- Phase 11 Step 6A: Student Charge Ledger (Foundation)
--
-- Introduces student_charges: one immutable-snapshot record per
-- student + fee_type + month + year stating what is owed and what has been paid.
-- Additive only. No breaking changes to existing tables or columns.

-- 1. Create student_charges table
CREATE TABLE IF NOT EXISTS student_charges (
    id BIGSERIAL PRIMARY KEY,
    school_id BIGINT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    fee_type_id BIGINT NOT NULL REFERENCES fee_types(id) ON DELETE CASCADE,
    month INTEGER NOT NULL,
    year INTEGER NOT NULL,
    base_amount NUMERIC(12, 2) NOT NULL,
    discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    late_fee_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    amount_due NUMERIC(12, 2) NOT NULL,
    amount_paid NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(20) NOT NULL DEFAULT 'UNPAID',
    due_date DATE,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_student_charges_month CHECK (month >= 1 AND month <= 12),
    CONSTRAINT chk_student_charges_base_amount CHECK (base_amount >= 0),
    CONSTRAINT chk_student_charges_discount_amount CHECK (discount_amount >= 0),
    CONSTRAINT chk_student_charges_late_fee_amount CHECK (late_fee_amount >= 0),
    CONSTRAINT chk_student_charges_amount_due_math CHECK (amount_due = (base_amount - discount_amount + late_fee_amount)),
    CONSTRAINT chk_student_charges_amount_due_positive CHECK (amount_due >= 0),
    CONSTRAINT chk_student_charges_amount_paid CHECK (amount_paid >= 0 AND amount_paid <= amount_due),
    CONSTRAINT chk_student_charges_status CHECK (status IN ('UNPAID', 'PARTIAL', 'PAID', 'WAIVED', 'CANCELLED')),
    CONSTRAINT uq_student_charges_student_fee_period UNIQUE (student_id, fee_type_id, month, year)
);

CREATE INDEX IF NOT EXISTS idx_student_charges_school_period ON student_charges (school_id, month, year);
CREATE INDEX IF NOT EXISTS idx_student_charges_student ON student_charges (student_id);

-- 2. Alter payments table to add nullable charge_id FK + index
ALTER TABLE payments ADD COLUMN IF NOT EXISTS charge_id BIGINT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_payments_charge'
    ) THEN
        ALTER TABLE payments
            ADD CONSTRAINT fk_payments_charge
            FOREIGN KEY (charge_id) REFERENCES student_charges(id)
            ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_payments_charge_id ON payments(charge_id);

-- 3. Idempotent Backfill:
-- For each existing PAID payment, create a charge and link it.
-- If legacy duplicates exist for the same (student_id, fee_type_id, month, year),
-- use the earliest PAID payment, link it, and leave any duplicate payments with
-- charge_id NULL without failing the migration.
WITH earliest_paid AS (
    SELECT DISTINCT ON (p.student_id, p.fee_type_id, p.payment_month, p.payment_year)
        p.id AS payment_id,
        p.school_id,
        p.student_id,
        p.fee_type_id,
        p.payment_month AS month,
        p.payment_year AS year,
        p.amount,
        COALESCE(p.paid_at, p.created_at, CURRENT_TIMESTAMP) AS paid_timestamp
    FROM payments p
    WHERE p.status = 'PAID'
      AND p.student_id IS NOT NULL
      AND p.fee_type_id IS NOT NULL
      AND p.payment_month IS NOT NULL
      AND p.payment_year IS NOT NULL
      AND p.amount IS NOT NULL
      AND p.amount > 0
    ORDER BY p.student_id, p.fee_type_id, p.payment_month, p.payment_year, p.paid_at ASC NULLS LAST, p.id ASC
)
INSERT INTO student_charges (
    school_id,
    student_id,
    fee_type_id,
    month,
    year,
    base_amount,
    discount_amount,
    late_fee_amount,
    amount_due,
    amount_paid,
    status,
    due_date,
    version,
    created_at,
    updated_at
)
SELECT
    ep.school_id,
    ep.student_id,
    ep.fee_type_id,
    ep.month,
    ep.year,
    ep.amount AS base_amount,
    0.00 AS discount_amount,
    0.00 AS late_fee_amount,
    ep.amount AS amount_due,
    ep.amount AS amount_paid,
    'PAID' AS status,
    NULL AS due_date,
    0 AS version,
    ep.paid_timestamp AS created_at,
    ep.paid_timestamp AS updated_at
FROM earliest_paid ep
ON CONFLICT (student_id, fee_type_id, month, year) DO NOTHING;

-- Link payments to their corresponding charge (earliest payment per charge)
WITH earliest_paid AS (
    SELECT DISTINCT ON (p.student_id, p.fee_type_id, p.payment_month, p.payment_year)
        p.id AS payment_id,
        p.student_id,
        p.fee_type_id,
        p.payment_month AS month,
        p.payment_year AS year
    FROM payments p
    WHERE p.status = 'PAID'
      AND p.student_id IS NOT NULL
      AND p.fee_type_id IS NOT NULL
      AND p.payment_month IS NOT NULL
      AND p.payment_year IS NOT NULL
      AND p.amount IS NOT NULL
      AND p.amount > 0
    ORDER BY p.student_id, p.fee_type_id, p.payment_month, p.payment_year, p.paid_at ASC NULLS LAST, p.id ASC
)
UPDATE payments p
SET charge_id = sc.id
FROM student_charges sc, earliest_paid ep
WHERE p.id = ep.payment_id
  AND sc.student_id = ep.student_id
  AND sc.fee_type_id = ep.fee_type_id
  AND sc.month = ep.month
  AND sc.year = ep.year
  AND p.charge_id IS NULL;

-- 4. Enable Row Level Security on student_charges (Step 4 pattern)
ALTER TABLE student_charges ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'schoolpay_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON student_charges TO schoolpay_app;
        GRANT USAGE, SELECT ON SEQUENCE student_charges_id_seq TO schoolpay_app;

        DROP POLICY IF EXISTS tenant_isolation_student_charges ON student_charges;
        CREATE POLICY tenant_isolation_student_charges ON student_charges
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
