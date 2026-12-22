CREATE TABLE receipt_notices (
    payment_id bigint PRIMARY KEY REFERENCES payments(id) ON DELETE CASCADE,
    school_id bigint NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
    guardian_id bigint REFERENCES parents(id) ON DELETE SET NULL,
    state varchar(16) NOT NULL DEFAULT 'QUEUED'
      CHECK (state IN ('QUEUED','SENDING','ACCEPTED','SANDBOX','SKIPPED','RETRY','FAILED','UNCERTAIN')),
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
    next_attempt timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX receipt_notices_due ON receipt_notices(school_id,next_attempt)
    WHERE state IN ('QUEUED','RETRY','SENDING');
ALTER TABLE receipt_notices ENABLE ROW LEVEL SECURITY;
CREATE POLICY receipt_notice_school ON receipt_notices TO schoolpay_app
    USING (school_id = nullif(current_setting('app.current_school_id',true),'')::bigint);
GRANT SELECT, INSERT, UPDATE ON receipt_notices TO schoolpay_app;
REVOKE DELETE ON receipt_notices FROM schoolpay_app;
