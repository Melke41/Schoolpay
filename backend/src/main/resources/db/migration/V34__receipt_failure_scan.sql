-- Minute-by-minute incident scan and school-scoped security overview.
-- Keep successful deliveries out of this index as receipt history grows.
CREATE INDEX receipt_notices_failures ON receipt_notices (school_id) INCLUDE (updated_at)
    WHERE state IN ('FAILED', 'UNCERTAIN');
