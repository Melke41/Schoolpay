ALTER TABLE admins DROP CONSTRAINT admins_staff_profile_check,
 ADD CONSTRAINT admins_staff_profile_check CHECK (staff_profile IN ('DIRECTOR','ACCOUNTANT','CASHIER','AUDITOR','REGISTRAR')),
 ADD COLUMN access_until timestamptz,
 ADD CONSTRAINT director_access_permanent CHECK (staff_profile <> 'DIRECTOR' OR access_until IS NULL);

CREATE TRIGGER staff_window_revoke AFTER UPDATE OF access_until ON admins FOR EACH ROW
 WHEN (OLD.access_until IS DISTINCT FROM NEW.access_until)
 EXECUTE FUNCTION revoke_changed_identity();

ALTER TABLE security_events ADD COLUMN previous_profile varchar(20), ADD COLUMN access_until timestamptz;
