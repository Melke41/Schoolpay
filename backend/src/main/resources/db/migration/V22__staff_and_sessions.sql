-- Existing sessions cannot attest to a second factor. Require a fresh sign-in.
UPDATE refresh_tokens SET is_revoked=true, replaced_by_token=null, token=encode(sha256(convert_to(token, 'UTF8')), 'hex');
ALTER TABLE refresh_tokens
 ADD COLUMN session_key uuid,
 ADD COLUMN staff_profile varchar(20) NOT NULL DEFAULT 'CASHIER',
 ADD COLUMN session_started timestamptz NOT NULL DEFAULT now(),
 ADD COLUMN last_activity timestamptz NOT NULL DEFAULT now(),
 ADD COLUMN factor_verified boolean NOT NULL DEFAULT false,
 ADD COLUMN device varchar(60) NOT NULL DEFAULT 'Browser';
CREATE UNIQUE INDEX one_live_rotation ON refresh_tokens(session_key) WHERE is_revoked=false;
CREATE INDEX active_session_owner ON refresh_tokens(user_role,user_id) WHERE is_revoked=false;
ALTER TABLE admins ADD COLUMN staff_profile varchar(20) NOT NULL DEFAULT 'CASHIER'
 CHECK(staff_profile in ('DIRECTOR','ACCOUNTANT','CASHIER'));
-- Keep one active director per school. Additional staff need an explicit assignment.
UPDATE admins SET staff_profile='DIRECTOR' WHERE role='SUPER_ADMIN' OR id IN (
 SELECT min(id) FROM admins WHERE role='SCHOOL_ADMIN' AND is_active GROUP BY school_id
);
CREATE TABLE staff_factors (
 admin_id bigint PRIMARY KEY REFERENCES admins(id) ON DELETE CASCADE,
 sealed_secret text NOT NULL, confirmed boolean NOT NULL DEFAULT false,
 issued_at timestamptz NOT NULL DEFAULT now(), last_step bigint NOT NULL DEFAULT -1
);
CREATE TABLE staff_recovery (
 admin_id bigint NOT NULL REFERENCES staff_factors(admin_id) ON DELETE CASCADE,
 code_digest char(64) NOT NULL, PRIMARY KEY(admin_id,code_digest)
);
CREATE FUNCTION revoke_changed_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='admins' THEN
  UPDATE refresh_tokens SET is_revoked=true WHERE user_id=OLD.id AND user_role IN ('SCHOOL_ADMIN','SUPER_ADMIN') AND NOT is_revoked;
 ELSE
  UPDATE refresh_tokens SET is_revoked=true WHERE user_id=OLD.id AND user_role='PARENT' AND NOT is_revoked;
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER staff_revoke AFTER UPDATE ON admins FOR EACH ROW
 WHEN ((OLD.phone,OLD.is_active,OLD.password_hash,OLD.staff_profile,OLD.role,OLD.school_id)
 IS DISTINCT FROM (NEW.phone,NEW.is_active,NEW.password_hash,NEW.staff_profile,NEW.role,NEW.school_id))
 EXECUTE FUNCTION revoke_changed_identity();
CREATE TRIGGER guardian_revoke AFTER UPDATE ON parents FOR EACH ROW
 WHEN ((OLD.phone,OLD.is_active,OLD.pin_hash) IS DISTINCT FROM (NEW.phone,NEW.is_active,NEW.pin_hash))
 EXECUTE FUNCTION revoke_changed_identity();
CREATE TRIGGER staff_delete_revoke AFTER DELETE ON admins FOR EACH ROW EXECUTE FUNCTION revoke_changed_identity();
CREATE TRIGGER guardian_delete_revoke AFTER DELETE ON parents FOR EACH ROW EXECUTE FUNCTION revoke_changed_identity();
CREATE FUNCTION student_guardian_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.parent_phone IS DISTINCT FROM OLD.parent_phone THEN NEW.parent_id=NULL; END IF;
 IF OLD.parent_id IS NOT NULL AND (TG_OP='DELETE' OR NEW.parent_id IS DISTINCT FROM OLD.parent_id OR NEW.is_active IS DISTINCT FROM OLD.is_active) THEN
  UPDATE refresh_tokens SET is_revoked=true WHERE user_role='PARENT' AND user_id=OLD.parent_id AND NOT is_revoked;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guardian_change BEFORE UPDATE OR DELETE ON students FOR EACH ROW EXECUTE FUNCTION student_guardian_change();
