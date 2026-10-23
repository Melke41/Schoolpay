-- V2__performance_indexes.sql
-- Production performance indexes and composite tenant indexes.

-- 1. Payments lookup by school + month + year
CREATE INDEX IF NOT EXISTS idx_payments_school_month_year ON payments(school_id, payment_month, payment_year);

-- 2. Payments by student
CREATE INDEX IF NOT EXISTS idx_payments_student ON payments(student_id);

-- 3. Payments by status
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);

-- 4. Students by school
CREATE INDEX IF NOT EXISTS idx_students_school ON students(school_id);

-- 5. Students by parent phone (for auto-linking children)
CREATE INDEX IF NOT EXISTS idx_students_parent_phone ON students(parent_phone);

-- 6. Audit logs by school and timestamp
CREATE INDEX IF NOT EXISTS idx_audit_logs_school ON audit_logs(school_id, logged_at DESC);

-- 7. Refresh tokens by phone and revocation status
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_phone ON refresh_tokens(user_phone, is_revoked);

-- 8. Notifications by school (unread)
CREATE INDEX IF NOT EXISTS idx_notifications_school_unread ON notifications(school_id, is_read);

-- 9. Login attempts by identifier and timestamp
CREATE INDEX IF NOT EXISTS idx_login_attempts_identifier ON login_attempts(identifier, attempted_at);

-- 10. Composite tenant index: active students per school
CREATE INDEX IF NOT EXISTS idx_students_school_is_active ON students(school_id, is_active);

-- 11. Composite tenant index: student payment ledger history
CREATE INDEX IF NOT EXISTS idx_payments_student_paid_at ON payments(student_id, paid_at DESC);

-- 12. Subscriptions by school, billing year and month
CREATE INDEX IF NOT EXISTS idx_subscriptions_school_year_month ON subscriptions(school_id, billing_year DESC, billing_month DESC);

-- 13. Import jobs by school and creation date
CREATE INDEX IF NOT EXISTS idx_import_jobs_school_created ON import_jobs(school_id, created_at DESC);
