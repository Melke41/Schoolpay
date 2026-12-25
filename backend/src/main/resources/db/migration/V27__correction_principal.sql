-- Existing full-principal requests have no trustworthy original snapshot.
-- Keep them as evidence. Reject and resubmit any still awaiting a decision.
ALTER TABLE correction_requests ADD COLUMN payment_snapshot jsonb;
ALTER TABLE correction_requests ADD CONSTRAINT correction_principal_cap CHECK (
    payment_snapshot IS NOT NULL
    AND (payment_snapshot->>'amount') IS NOT NULL
    AND principal <= (payment_snapshot->>'amount')::numeric
) NOT VALID;
