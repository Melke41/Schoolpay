-- V15: Reliability & scale indexes for 30+ schools / 30,000+ students / 500+ concurrent parents
CREATE INDEX IF NOT EXISTS idx_payments_status_created ON payments(status, created_at);
CREATE INDEX IF NOT EXISTS idx_payments_school_year_status ON payments(school_id, payment_year, status);
CREATE INDEX IF NOT EXISTS idx_payments_year_status ON payments(payment_year, status);
CREATE INDEX IF NOT EXISTS idx_payments_school_paid_at ON payments(school_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_students_parent_active ON students(parent_id, is_active);
CREATE INDEX IF NOT EXISTS idx_student_charges_school_status_due ON student_charges(school_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_audit_logs_logged_at ON audit_logs(logged_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_school_resource ON audit_logs(school_id, resource_type, resource_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_logged ON audit_logs(actor_phone, logged_at DESC);
