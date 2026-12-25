-- A reactivation must never silently restore a previously verified relationship.
-- Keep the existing BEFORE trigger's session revocation in the same transaction.
CREATE OR REPLACE FUNCTION student_guardian_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND (NEW.parent_phone IS DISTINCT FROM OLD.parent_phone
     OR NEW.school_id IS DISTINCT FROM OLD.school_id OR NEW.is_active IS NOT TRUE
     OR OLD.is_active IS NOT TRUE) THEN
  NEW.parent_id=NULL;
 END IF;
 IF OLD.parent_id IS NOT NULL AND (TG_OP='DELETE' OR NEW.parent_id IS DISTINCT FROM OLD.parent_id) THEN
  UPDATE public.refresh_tokens SET is_revoked=true
    WHERE user_role='PARENT' AND user_id=OLD.parent_id AND NOT is_revoked;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;

-- A phone correction at the account level also affects links in other schools.
CREATE FUNCTION detach_guardian() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE public.students SET parent_id=NULL WHERE parent_id=OLD.id;
 RETURN NULL;
END $$;
CREATE TRIGGER detach_guardian AFTER UPDATE ON public.parents FOR EACH ROW
 WHEN ((OLD.phone,OLD.is_active) IS DISTINCT FROM (NEW.phone,NEW.is_active))
 EXECUTE FUNCTION detach_guardian();

UPDATE public.students s SET parent_id=NULL WHERE parent_id IS NOT NULL
 AND (s.is_active IS NOT TRUE OR NOT EXISTS (
     SELECT FROM public.parents p WHERE p.id=s.parent_id AND p.is_active AND p.phone=s.parent_phone));
