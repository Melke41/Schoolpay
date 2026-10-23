# Production Database Migration Checklist

## Pre-Migration
- [ ] Supabase project created and running
- [ ] Connection pooler URL obtained and tested
- [ ] SSL connection verified
- [ ] Database password stored in .env.production
- [ ] Backend connects successfully to Supabase

## Schema Verification
Run this SQL in Supabase SQL Editor to verify all tables exist:
```sql
SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;
```

Expected tables:
- [ ] admins
- [ ] audit_logs
- [ ] fee_types
- [ ] login_attempts
- [ ] notification_preferences
- [ ] notifications
- [ ] parents
- [ ] payments
- [ ] refresh_tokens
- [ ] reminder_logs
- [ ] schools
- [ ] students
- [ ] subscriptions
- [ ] report_configs (if created)

## Seed Data Verification
```sql
-- Verify super admin exists
SELECT id, name, phone, role FROM admins WHERE role = 'SUPER_ADMIN';
```
Expected: 1 row with phone 0900000000

## Performance Indexes
Run in Supabase SQL Editor:
```sql
-- Payments lookup by school + month + year
CREATE INDEX IF NOT EXISTS idx_payments_school_month_year ON payments(school_id, payment_month, payment_year);

-- Payments by student
CREATE INDEX IF NOT EXISTS idx_payments_student ON payments(student_id);

-- Payments by status
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);

-- Students by school
CREATE INDEX IF NOT EXISTS idx_students_school ON students(school_id);

-- Students by parent phone (for auto-linking)
CREATE INDEX IF NOT EXISTS idx_students_parent_phone ON students(parent_phone);

-- Audit logs by school
CREATE INDEX IF NOT EXISTS idx_audit_logs_school ON audit_logs(school_id, logged_at DESC);

-- Refresh tokens by phone
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_phone ON refresh_tokens(user_phone, is_revoked);

-- Notifications by school (unread)
CREATE INDEX IF NOT EXISTS idx_notifications_school_unread ON notifications(school_id, is_read);

-- Login attempts by identifier
CREATE INDEX IF NOT EXISTS idx_login_attempts_identifier ON login_attempts(identifier, attempted_at);
```

## Backup Strategy
Supabase free tier includes:
- Point-in-time recovery (last 7 days)
- Daily backups

For additional backups:
```sql
-- Export payments table (run monthly)
COPY payments TO '/tmp/payments_backup.csv' WITH (FORMAT csv, HEADER true);
```

## Production Data Checklist
Before going live with real schools:
- [ ] Super admin password changed from Admin@2024!
- [ ] Test school and test data removed
- [ ] Real school added via super admin panel
- [ ] School admin created for real school
- [ ] Subscription generated for school
- [ ] Test payment flow with real Telebirr account
- [ ] SMS notifications tested with real phone

## Rollback Plan
If production DB issues occur:
1. Revert Docker image to previous tag
2. Supabase point-in-time recovery available
3. Schema changes are versioned and additive via Flyway (ddl-auto=validate)
4. No destructive migrations in codebase
