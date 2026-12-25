ALTER TABLE admins ADD COLUMN temporary_password_expires timestamptz;

CREATE TABLE factor_replacement (
 admin_id bigint PRIMARY KEY REFERENCES staff_factors(admin_id) ON DELETE CASCADE,
 session_key uuid NOT NULL,
 sealed_secret text NOT NULL,
 expires_at timestamptz NOT NULL
);
CREATE TABLE guardian_recovery (
 parent_id bigint PRIMARY KEY REFERENCES parents(id) ON DELETE CASCADE,
 code_digest char(64) NOT NULL,
 expires_at timestamptz NOT NULL
);
REVOKE ALL ON factor_replacement,guardian_recovery FROM schoolpay_app;

-- Roles switching inside school transactions must not gain access to secret material.
-- Binding a pending replacement to a live session makes a password change cancel it.
-- A changed guardian PIN/phone makes any outstanding recovery code obsolete.
CREATE FUNCTION discard_guardian_recovery() RETURNS trigger LANGUAGE plpgsql
 SECURITY DEFINER SET search_path = pg_catalog,public AS $$
BEGIN
 DELETE FROM public.guardian_recovery WHERE parent_id=OLD.id;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION discard_guardian_recovery() FROM PUBLIC;
CREATE TRIGGER invalidate_guardian_code AFTER UPDATE ON parents FOR EACH ROW
 WHEN ((OLD.phone,OLD.pin_hash,OLD.is_active) IS DISTINCT FROM (NEW.phone,NEW.pin_hash,NEW.is_active))
 EXECUTE FUNCTION discard_guardian_recovery();
