-- V3__constraints_hardening.sql
-- Safe domain constraints and data integrity hardening.
-- All constraint definitions are verified idempotent.

-- 1. Ensure payments amount is strictly positive
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_payments_amount_positive'
    ) THEN
        ALTER TABLE payments ADD CONSTRAINT chk_payments_amount_positive CHECK (amount > 0);
    END IF;
END $$;

-- 2. Ensure fee_types amount is strictly positive
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_fee_types_amount_positive'
    ) THEN
        ALTER TABLE fee_types ADD CONSTRAINT chk_fee_types_amount_positive CHECK (amount > 0);
    END IF;
END $$;

-- 3. Ensure subscriptions amount is non-negative
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_subscriptions_amount_positive'
    ) THEN
        ALTER TABLE subscriptions ADD CONSTRAINT chk_subscriptions_amount_positive CHECK (amount >= 0);
    END IF;
END $$;

-- 4. Ensure payment month is between 1 and 12
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_payments_month_valid'
    ) THEN
        ALTER TABLE payments ADD CONSTRAINT chk_payments_month_valid CHECK (payment_month >= 1 AND payment_month <= 12);
    END IF;
END $$;

-- 5. Ensure billing month is between 1 and 12
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_subscriptions_month_valid'
    ) THEN
        ALTER TABLE subscriptions ADD CONSTRAINT chk_subscriptions_month_valid CHECK (billing_month >= 1 AND billing_month <= 12);
    END IF;
END $$;

-- 6. Enforce NOT NULL on tenant school_id for tables that must always belong to a school
ALTER TABLE subscriptions ALTER COLUMN school_id SET NOT NULL;
ALTER TABLE notifications ALTER COLUMN school_id SET NOT NULL;
ALTER TABLE reminder_logs ALTER COLUMN school_id SET NOT NULL;
