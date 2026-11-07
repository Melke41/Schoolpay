-- V14: Add calendar_type to schools for Ethiopian vs Gregorian academic calendar support
ALTER TABLE schools 
ADD COLUMN IF NOT EXISTS calendar_type VARCHAR(20) NOT NULL DEFAULT 'ETHIOPIAN';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_schools_calendar_type'
    ) THEN
        ALTER TABLE schools 
        ADD CONSTRAINT chk_schools_calendar_type 
        CHECK (calendar_type IN ('ETHIOPIAN', 'GREGORIAN'));
    END IF;
END $$;
