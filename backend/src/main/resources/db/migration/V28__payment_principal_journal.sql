-- Each row is one atomic debit/credit pair. The source is confirmed principal,
-- independent of any platform fees, processor fees or later settlement.
CREATE TABLE public.payment_journal (
    payment_id bigint PRIMARY KEY,
    school_id bigint NOT NULL,
    student_id bigint NOT NULL,
    currency varchar(10) NOT NULL CHECK (btrim(currency) <> ''),
    debit_collections numeric(38,2) NOT NULL CHECK (debit_collections > 0 AND debit_collections <> 'NaN'),
    credit_receivables numeric(38,2) NOT NULL CHECK (credit_receivables = debit_collections),
    posted_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (school_id, payment_id) REFERENCES public.payments(school_id, id) ON DELETE RESTRICT
);
CREATE INDEX payment_journal_school ON public.payment_journal(school_id, posted_at);
ALTER TABLE public.payment_journal ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.payment_journal FROM PUBLIC, schoolpay_guardian, schoolpay_app;
GRANT SELECT ON public.payment_journal TO schoolpay_app;
CREATE POLICY journal_school ON public.payment_journal FOR SELECT TO schoolpay_app
    USING (school_id = nullif(current_setting('app.current_school_id',true),'')::bigint);

CREATE FUNCTION public.protect_payment_journal() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Payment journal entries are immutable';
END $$;
CREATE TRIGGER immutable_payment_journal BEFORE UPDATE OR DELETE ON public.payment_journal
    FOR EACH ROW EXECUTE FUNCTION public.protect_payment_journal();

-- Scoped school writers have no direct posting privileges.
CREATE FUNCTION public.post_payment_principal() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
    IF TG_RELID <> 'public.payments'::regclass THEN
        RAISE EXCEPTION 'Unexpected journal source';
    END IF;
    IF TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'PAID' THEN
        INSERT INTO public.payment_journal
            (payment_id, school_id, student_id, currency, debit_collections, credit_receivables)
        VALUES (NEW.id, NEW.school_id, NEW.student_id, NEW.currency, NEW.amount, NEW.amount);
    END IF;
    RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.post_payment_principal() FROM PUBLIC;
CREATE TRIGGER post_payment_principal AFTER INSERT OR UPDATE OF status ON public.payments
    FOR EACH ROW WHEN (NEW.status = 'PAID') EXECUTE FUNCTION public.post_payment_principal();

INSERT INTO public.payment_journal
    (payment_id, school_id, student_id, currency, debit_collections, credit_receivables)
SELECT id, school_id, student_id, currency, amount, amount FROM public.payments WHERE status = 'PAID';

-- Preserve original postings on refund. A refund approval is not a money movement.
CREATE VIEW public.payment_journal_mismatches WITH (security_invoker = true) AS
SELECT p.school_id, p.id AS payment_id,
       CASE WHEN j.payment_id IS NULL THEN 'MISSING'
            WHEN p.status NOT IN ('PAID','REFUNDED') THEN 'STATUS'
            WHEN p.student_id <> j.student_id THEN 'STUDENT'
            WHEN p.currency <> j.currency THEN 'CURRENCY'
            ELSE 'AMOUNT' END AS reason
FROM public.payments p
LEFT JOIN public.payment_journal j ON j.payment_id = p.id AND j.school_id = p.school_id
WHERE (p.status = 'PAID' AND j.payment_id IS NULL)
   OR (j.payment_id IS NOT NULL AND (p.status NOT IN ('PAID','REFUNDED')
       OR p.student_id <> j.student_id OR p.currency <> j.currency
       OR p.amount <> j.debit_collections OR p.amount <> j.credit_receivables));
REVOKE ALL ON public.payment_journal_mismatches FROM PUBLIC, schoolpay_app, schoolpay_guardian;
GRANT SELECT ON public.payment_journal_mismatches TO schoolpay_app;

-- NULL for historical runs which never checked the journal.
ALTER TABLE public.reconciliation_runs ADD COLUMN journal_mismatch_count bigint;
REVOKE ALL ON public.reconciliation_runs FROM schoolpay_app, schoolpay_guardian;
