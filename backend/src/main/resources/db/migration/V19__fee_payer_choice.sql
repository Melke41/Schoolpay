ALTER TABLE school_fee_settings
    ADD COLUMN payer_choice_allowed boolean NOT NULL DEFAULT false,
    ADD COLUMN policy_version bigint NOT NULL DEFAULT 0;
