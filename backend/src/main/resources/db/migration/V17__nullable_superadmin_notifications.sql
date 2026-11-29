-- V17: Allow super-admin system notifications (school_id IS NULL, e.g. new school registration alerts)
ALTER TABLE notifications ALTER COLUMN school_id DROP NOT NULL;
