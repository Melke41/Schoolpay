-- Transaction-local roles. Do not grant school staff a platform-wide bypass.
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='schoolpay_guardian') THEN
        CREATE ROLE schoolpay_guardian NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
    END IF;
    IF EXISTS (SELECT FROM pg_roles WHERE rolname IN ('schoolpay_app','schoolpay_guardian')
               AND (rolsuper OR rolbypassrls OR rolcanlogin OR rolcreaterole OR rolcreatedb))
       OR EXISTS (SELECT FROM pg_class WHERE relnamespace='public'::regnamespace
                  AND relowner IN ('schoolpay_app'::regrole,'schoolpay_guardian'::regrole))
       OR EXISTS (SELECT FROM pg_auth_members WHERE member IN ('schoolpay_app'::regrole,'schoolpay_guardian'::regrole)) THEN
        RAISE EXCEPTION 'Scope roles must be unprivileged NOLOGIN roles without role memberships or object ownership';
    END IF;
END $$;

ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refresh_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY scoped_school ON public.schools TO schoolpay_app
    USING (id=nullif(current_setting('app.current_school_id',true),'')::bigint);
CREATE POLICY scoped_admin ON public.admins TO schoolpay_app
    USING (school_id=nullif(current_setting('app.current_school_id',true),'')::bigint AND role='SCHOOL_ADMIN');
CREATE POLICY school_guardian_directory ON public.parents FOR SELECT TO schoolpay_app
    USING (EXISTS (SELECT FROM public.students s WHERE s.parent_id=parents.id OR s.parent_phone=parents.phone));
-- The BEFORE trigger on a student removes access while the old link is still visible.
CREATE POLICY school_revocation ON public.refresh_tokens TO schoolpay_app
    USING ((user_role='SCHOOL_ADMIN' AND school_id=nullif(current_setting('app.current_school_id',true),'')::bigint)
        OR (user_role='PARENT' AND EXISTS (SELECT FROM public.students s WHERE s.parent_id=refresh_tokens.user_id)))
    WITH CHECK (is_revoked);
REVOKE DELETE, INSERT ON public.schools,public.admins FROM schoolpay_app;
REVOKE UPDATE, DELETE, INSERT ON public.parents FROM schoolpay_app;
REVOKE ALL ON public.refresh_tokens FROM schoolpay_app;
GRANT SELECT(user_id,user_role,school_id,is_revoked), UPDATE(is_revoked) ON public.refresh_tokens TO schoolpay_app;
REVOKE ALL ON public.flyway_schema_history FROM schoolpay_app;

-- This condition is ANDed with existing policies even if a legacy bypass flag is set.
DO $$
DECLARE t text;
BEGIN
    FOR t IN
        SELECT c.relname FROM pg_class c JOIN pg_attribute a ON a.attrelid=c.oid
        WHERE c.relnamespace='public'::regnamespace AND c.relkind='r' AND c.relrowsecurity
          AND a.attname='school_id' AND NOT a.attisdropped AND c.relname<>'refresh_tokens'
    LOOP
        EXECUTE format('CREATE POLICY school_required ON public.%I AS RESTRICTIVE TO schoolpay_app
           USING (school_id=nullif(current_setting(''app.current_school_id'',true),'''')::bigint)',t);
    END LOOP;
END $$;

-- A guardian may have active children at multiple schools. Match each dependent
-- record to the child's school and ID, including historical payments.
GRANT USAGE ON SCHEMA public TO schoolpay_guardian;
GRANT SELECT ON public.parents,public.students,public.schools,public.payments,public.student_charges,public.fee_types
    TO schoolpay_guardian;
CREATE POLICY guardian_self ON public.parents FOR SELECT TO schoolpay_guardian
    USING (id=nullif(current_setting('app.current_guardian_id',true),'')::bigint AND is_active);
CREATE POLICY guardian_child ON public.students FOR SELECT TO schoolpay_guardian
    USING (is_active AND EXISTS (SELECT FROM public.parents p WHERE p.id=students.parent_id AND p.phone=students.parent_phone));
CREATE POLICY guardian_school ON public.schools FOR SELECT TO schoolpay_guardian
    USING (EXISTS (SELECT FROM public.students s WHERE s.school_id=schools.id));
CREATE POLICY guardian_fees ON public.fee_types FOR SELECT TO schoolpay_guardian
    USING (EXISTS (SELECT FROM public.students s WHERE s.school_id=fee_types.school_id));
CREATE POLICY guardian_charges ON public.student_charges FOR SELECT TO schoolpay_guardian
    USING (EXISTS (SELECT FROM public.students s WHERE s.id=student_charges.student_id AND s.school_id=student_charges.school_id));
CREATE POLICY guardian_payments ON public.payments FOR SELECT TO schoolpay_guardian
    USING (EXISTS (SELECT FROM public.students s WHERE s.id=payments.student_id AND s.school_id=payments.school_id));
CREATE INDEX IF NOT EXISTS guardian_active_children ON public.students(parent_id,school_id,id) WHERE is_active;
