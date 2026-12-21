-- Keep the free period independent of subsequent paid access dates.
ALTER TABLE schools ADD COLUMN trial_through date,
    ADD COLUMN fixed_monthly_rate numeric(14,2) CHECK (fixed_monthly_rate > 0);
UPDATE schools SET trial_through = subscription_end_date WHERE subscription_status = 'TRIAL';
ALTER TABLE subscriptions ADD COLUMN active_students bigint CHECK (active_students >= 0),
    ADD COLUMN monthly_rate numeric(14,2) CHECK (monthly_rate > 0),
    ADD COLUMN service_from date;
-- Fail migration for ambiguous duplicates rather than silently discarding invoices.
CREATE UNIQUE INDEX subscriptions_one_per_period ON subscriptions(school_id, billing_year, billing_month);
