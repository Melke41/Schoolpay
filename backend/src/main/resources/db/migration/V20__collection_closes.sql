-- New revisions preserve the original count and the independent review.
CREATE TABLE collection_closes (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    school_id bigint NOT NULL REFERENCES schools(id),
    business_day date NOT NULL,
    revision integer NOT NULL CHECK (revision > 0),
    prepared_by bigint NOT NULL REFERENCES admins(id),
    prepared_at timestamptz NOT NULL DEFAULT now(),
    due_on date NOT NULL,
    reason varchar(300) NOT NULL CHECK (length(trim(reason)) >= 3),
    snapshot text NOT NULL,
    evidence text NOT NULL,
    comparison text NOT NULL,
    issue_count integer NOT NULL CHECK (issue_count >= 0),
    UNIQUE (school_id, business_day, revision),
    UNIQUE (school_id, id)
);

CREATE TABLE collection_approvals (
    school_id bigint NOT NULL,
    close_id bigint PRIMARY KEY,
    approved_by bigint NOT NULL REFERENCES admins(id),
    approved_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (school_id, close_id) REFERENCES collection_closes(school_id, id)
);

-- A bank reference can recur on a corrected revision of the same day only.
CREATE TABLE collection_deposits (
    school_id bigint NOT NULL REFERENCES schools(id),
    bank_reference varchar(100) NOT NULL,
    business_day date NOT NULL,
    PRIMARY KEY (school_id, bank_reference)
);

DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['collection_closes','collection_approvals','collection_deposits'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('REVOKE UPDATE, DELETE ON %I FROM schoolpay_app', t);
        EXECUTE format('GRANT SELECT, INSERT ON %I TO schoolpay_app', t);
        EXECUTE format('CREATE POLICY tenant_isolation ON %I TO schoolpay_app
            USING (school_id = nullif(current_setting(''app.current_school_id'', true), '''')::bigint)', t);
    END LOOP;
END $$;
