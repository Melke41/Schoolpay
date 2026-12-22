-- Preserve the old association for review without granting access from a phone match.
CREATE TABLE guardian_rechecks (
 school_id bigint NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
 student_id bigint PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
 previous_parent bigint REFERENCES parents(id) ON DELETE SET NULL
);
INSERT INTO guardian_rechecks SELECT school_id,id,parent_id FROM students WHERE parent_id IS NOT NULL;
UPDATE students SET parent_id=NULL WHERE parent_id IS NOT NULL;

CREATE TABLE security_events (
 id bigserial PRIMARY KEY,
 school_id bigint NOT NULL REFERENCES schools(id),
 actor bigint NOT NULL REFERENCES admins(id),
 action varchar(32) NOT NULL,
 subject bigint NOT NULL,
 evidence varchar(64) NOT NULL,
 occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX security_events_school ON security_events(school_id,id DESC);
CREATE UNIQUE INDEX payments_school_identity ON payments(school_id,id);
CREATE TABLE correction_requests (
 id bigserial PRIMARY KEY,
 school_id bigint NOT NULL,
 payment_id bigint NOT NULL,
 kind text NOT NULL CHECK(kind IN ('REFUND','CASH_REVERSAL')),
 principal numeric(19,2) NOT NULL CHECK(principal>0),
 creator bigint NOT NULL REFERENCES admins(id),
 evidence varchar(64) NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(school_id,id,creator),
 FOREIGN KEY(school_id,payment_id) REFERENCES payments(school_id,id)
);
CREATE INDEX correction_payment ON correction_requests(school_id,payment_id);
CREATE TABLE correction_decisions (
 request_id bigint PRIMARY KEY,
 school_id bigint NOT NULL,
 creator bigint NOT NULL,
 reviewer bigint NOT NULL REFERENCES admins(id),
 decision text NOT NULL CHECK(decision IN ('APPROVE','REJECT')),
 evidence varchar(64) NOT NULL,
 decided_at timestamptz NOT NULL DEFAULT now(),
 CHECK(reviewer<>creator),
 FOREIGN KEY(school_id,request_id,creator) REFERENCES correction_requests(school_id,id,creator)
);
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['guardian_rechecks','security_events','correction_requests','correction_decisions'] LOOP
  EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE UPDATE,DELETE ON %I FROM schoolpay_app',t);
  EXECUTE format('GRANT SELECT,INSERT ON %I TO schoolpay_app',t);
  EXECUTE format('CREATE POLICY tenant_isolation ON %I TO schoolpay_app USING
   (school_id=nullif(current_setting(''app.current_school_id'',true),'''')::bigint)',t);
 END LOOP;
END $$;

-- Enrollment and recovery run outside the school service role.
REVOKE ALL ON staff_factors,staff_recovery FROM schoolpay_app;
GRANT SELECT(admin_id,confirmed) ON staff_factors TO schoolpay_app;
