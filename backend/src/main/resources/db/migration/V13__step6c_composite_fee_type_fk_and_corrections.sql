-- V13__step6c_composite_fee_type_fk_and_corrections.sql
-- Step 6C Schema Corrections: Composite Foreign Key for Cross-Tenant Integrity

-- 1. Ensure fee_types has UNIQUE (school_id, id) to support composite tenant foreign key
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'uq_fee_types_school_id_id'
    ) THEN
        ALTER TABLE fee_types ADD CONSTRAINT uq_fee_types_school_id_id UNIQUE (school_id, id);
    END IF;
END $$;

-- 2. Hardening student_charges -> fee_types to enforce identical tenant (school_id, fee_type_id)
DO $$
BEGIN
    -- Drop old single-column FK if present
    IF EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'student_charges_fee_type_id_fkey'
    ) THEN
        ALTER TABLE student_charges DROP CONSTRAINT student_charges_fee_type_id_fkey;
    END IF;

    -- Drop existing composite FK if present
    IF EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_student_charges_fee_type_school'
    ) THEN
        ALTER TABLE student_charges DROP CONSTRAINT fk_student_charges_fee_type_school;
    END IF;

    -- Add composite FK referencing (school_id, id) on fee_types with ON DELETE RESTRICT
    ALTER TABLE student_charges
        ADD CONSTRAINT fk_student_charges_fee_type_school
        FOREIGN KEY (school_id, fee_type_id)
        REFERENCES fee_types(school_id, id)
        ON DELETE RESTRICT;
END $$;
