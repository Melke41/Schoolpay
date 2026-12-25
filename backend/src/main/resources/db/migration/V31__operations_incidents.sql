-- Platform-wide aggregates only. No phones, IPs, tokens or provider payloads.
CREATE TABLE operations_incidents (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    signal text NOT NULL,
    severity text NOT NULL CHECK (severity IN ('HIGH','CRITICAL')),
    affected bigint NOT NULL CHECK (affected > 0),
    source_marker text NOT NULL,
    opened_at timestamptz NOT NULL DEFAULT now(),
    last_seen timestamptz NOT NULL DEFAULT now(),
    resolved_at timestamptz,
    resolved_by bigint,
    case_reference text CHECK (case_reference ~ '^[A-Za-z0-9_./-]{4,64}$'),
    CHECK (num_nonnulls(resolved_at,resolved_by,case_reference) IN (0,3))
);
CREATE UNIQUE INDEX operations_one_open ON operations_incidents(signal) WHERE resolved_at IS NULL;
CREATE INDEX operations_history ON operations_incidents(signal,id DESC);
CREATE INDEX failed_login_window ON login_attempts(attempted_at) WHERE NOT success;
REVOKE ALL ON operations_incidents FROM PUBLIC, schoolpay_app, schoolpay_guardian;
REVOKE ALL ON SEQUENCE operations_incidents_id_seq FROM PUBLIC, schoolpay_app, schoolpay_guardian;
