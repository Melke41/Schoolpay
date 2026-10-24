-- V8__sibling_rules_and_staff_benefits.sql
-- Phase 11 Step 6B-FIX: Sibling configuration (categories, ordering, 4th+ child percent) and staff child benefits

-- 1. Add new columns to school_payment_settings
ALTER TABLE school_payment_settings
    ADD COLUMN IF NOT EXISTS sibling_fee_categories VARCHAR(255) NOT NULL DEFAULT 'TUITION',
    ADD COLUMN IF NOT EXISTS sibling_ordering VARCHAR(50) NOT NULL DEFAULT 'OLDEST_FIRST',
    ADD COLUMN IF NOT EXISTS sibling_4th_plus_percent NUMERIC(5, 2),
    ADD COLUMN IF NOT EXISTS staff_child_default_percent NUMERIC(5, 2) NOT NULL DEFAULT 0.00;

-- 2. Add validation check constraints
ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_school_payment_settings_sibling_ordering
    CHECK (sibling_ordering IN ('OLDEST_FIRST', 'YOUNGEST_FIRST', 'HIGHEST_GRADE_FIRST'));

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_school_payment_settings_sibling_4th_plus
    CHECK (sibling_4th_plus_percent IS NULL OR (sibling_4th_plus_percent BETWEEN 0 AND 100));

ALTER TABLE school_payment_settings
    ADD CONSTRAINT chk_school_payment_settings_staff_child_default
    CHECK (staff_child_default_percent BETWEEN 0 AND 100);
