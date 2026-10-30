# Migration Rehearsal Drill Procedure (Zero-Docker / Standalone PostgreSQL)

This document provides the exact rehearsal procedure to validate Flyway database migrations (`V1` through `V10`) before running them against the production database, specifically tailored for workstations and servers without Docker.

---

## 1. Migration Inventory (V1 through V10)

The following table catalogs every Flyway migration script, the objects it creates, and the columns it alters:

| Migration File | Description | Tables Created / Objects Added | Tables Altered & Columns Added |
|---|---|---|---|
| `V1__baseline_schema.sql` | Baseline Schema | `schools`, `admins`, `parents`, `students`, `fee_types`, `payments`, `subscriptions`, `notifications`, `reminder_logs`, `notification_preferences`, `refresh_tokens`, `login_attempts`, `audit_logs`, `school_registrations`, `import_jobs` | Baseline tables created |
| `V2__performance_indexes.sql` | Performance Indexes | 13 production composite & tenant indexes | Indexes on `payments`, `students`, `audit_logs`, `refresh_tokens`, `notifications`, `login_attempts`, `subscriptions`, `import_jobs` |
| `V3__constraints_hardening.sql` | Domain Constraints Hardening | Check constraints on amounts & month ranges | `payments` (`chk_payments_amount_positive`, `chk_payments_month_valid`), `fee_types` (`chk_fee_types_amount_positive`), `subscriptions` (`chk_subscriptions_amount_positive`, `chk_subscriptions_month_valid`, `school_id NOT NULL`), `notifications` (`school_id NOT NULL`), `reminder_logs` (`school_id NOT NULL`) |
| `V4__payment_hardening_and_state_machine.sql` | Payment State Machine & Review Queue | `payment_status_history`, `webhook_events`, `payment_review_queue`, `reconciliation_runs` | `schools` (added `settlement_method`, `merchant_account_ref`) |
| `V5__row_level_security.sql` | Defense-in-Depth Row-Level Security | Application role `schoolpay_app` (guarded with `IF NOT EXISTS`) | RLS enabled on 8 tenant tables (`students`, `fee_types`, `payments`, `subscriptions`, `notifications`, `reminder_logs`, `audit_logs`, `import_jobs`) with fail-closed tenant isolation policies |
| `V6__student_charges_ledger.sql` | Student Charge Ledger Foundation | `student_charges` (immutable period snapshot) | `payments` (added `charge_id` FK, `idx_payments_charge_id`); idempotent charge backfill from historical PAID payments |
| `V7__partial_payments_discounts_and_siblings.sql` | Partial Payments, Sibling Rules & Discounts | `charge_adjustments`, `student_discounts`, `school_payment_settings` | `student_charges` (added `discount_amount`, `late_fee_amount`, `amount_due`, `due_date`, `version`, `updated_at`), `students` (added `exclude_from_sibling_discount`), `payments` (added `applied_to_charge`, partial unique index `idx_payments_unique_pending_charge`), RLS on 3 new tables |
| `V8__sibling_rules_and_staff_benefits.sql` | Sibling Categories & Staff Child Benefits | Check constraints on sibling rules | `school_payment_settings` (added `sibling_fee_categories`, `sibling_ordering`, `sibling_4th_plus_percent`, `staff_child_default_percent`) |
| `V9__due_dates_late_fees_and_platform_fees.sql` | Due Dates, Late Fees & Platform Fees | `school_fee_settings`, `platform_fee_ledger` | `school_payment_settings` (added `due_dates_enabled`, `due_day_of_month`, `grace_period_days`, `late_fee_enabled`, `late_fee_type`, `late_fee_flat_amount`, `late_fee_percent`, `late_fee_max_amount`, `late_fee_categories`, `early_discount_enabled`, `early_discount_percent`, `early_discount_days_before_due`, `reminder_days_before_due`), `student_charges` (added `due_date`), `payments` (added `early_discount_amount`, `platform_fee_amount`, `gross_amount`, `fee_mode_snapshot`, `fee_percent_snapshot`, `fee_flat_snapshot`), `charge_adjustments` (extended sources), RLS on new tables |
| `V10__constraints_and_column_alignment.sql` | Constraints Hardening & Column Alignment | Missing checks, grants & alignment | `school_payment_settings` (renamed `due_day_of_month` -> `due_date_day_of_month`, 1-28 check, flat/percent config validation), `school_fee_settings` (`fee_min_amount <= fee_max_amount`), `payments` (non-negative checks), full DML grants on `platform_fee_ledger` to `schoolpay_app` |
| `V11__step6c_hardening_and_integrity.sql` | Step 6C Integrity Hardening | Partial unique index, RESTRICT FKs, range checks | `charge_adjustments` (partial unique index on `charge_id` WHERE `type = 'LATE_FEE'`), `school_payment_settings` (CHECK 0-100 on percentages, `min_partial_amount >= 0`, `sibling_ordering` enum check), `ON DELETE RESTRICT` on `student_charges`, `charge_adjustments`, `platform_fee_ledger`, guarded `ALTER ROLE schoolpay_app NOLOGIN` |

---

## 2. Prerequisites & Environment Setup

- Workstation with local PostgreSQL 16+ or free/staging Supabase project.
- Java 17+ and Maven wrapper (`.\mvnw.cmd`).
- Environment variable:
  ```bash
  export REHEARSAL_DB_URL="jdbc:postgresql://localhost:5432/schoolpay_rehearsal"
  export REHEARSAL_DB_USER="postgres"
  export REHEARSAL_DB_PASSWORD="postgres_password"
  ```

---

## 3. Pre-Flight Read-Only SQL (Executes on PRE-Migration Schema / V1 Baseline)

These queries are strictly read-only and **MUST NOT** reference any table or column added after V1 (no `student_charges`, `school_payment_settings`, `school_fee_settings`, etc.):

```sql
-- 1. Check if flyway_schema_history exists
SELECT EXISTS (
    SELECT 1 FROM information_schema.tables 
    WHERE table_schema = 'public' AND table_name = 'flyway_schema_history'
) AS flyway_exists;

-- 2. Distinct payments.status values in production
SELECT DISTINCT status FROM payments ORDER BY status;

-- 3. Duplicate PAID payments per student + fee_type + month + year
SELECT student_id, fee_type_id, payment_month, payment_year, COUNT(*) AS paid_count
FROM payments
WHERE status = 'PAID'
GROUP BY student_id, fee_type_id, payment_month, payment_year
HAVING COUNT(*) > 1;

-- 4. PAID payments with NULL month or year
SELECT id, tx_ref
FROM payments
WHERE status = 'PAID' AND (payment_month IS NULL OR payment_year IS NULL);

-- 5. Payments with amount <= 0 or NULL school_id
SELECT id, tx_ref, amount, school_id
FROM payments
WHERE amount <= 0 OR school_id IS NULL;

-- 6. Payments whose school_id differs from student's school_id
SELECT p.id AS payment_id, p.school_id AS payment_school_id, s.id AS student_id, s.school_id AS student_school_id
FROM payments p
JOIN students s ON p.student_id = s.id
WHERE p.school_id <> s.school_id;

-- 7. Duplicate tx references
SELECT tx_ref, COUNT(*) AS count
FROM payments
WHERE tx_ref IS NOT NULL
GROUP BY tx_ref
HAVING COUNT(*) > 1;

-- 8. Verify if physical receipt_number column exists in schema
SELECT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'payments' AND column_name = 'receipt_number'
) AS has_receipt_number_column;

-- 9. Check for rows in tenant tables with NULL school_id
SELECT 'students' AS tbl, COUNT(*) AS null_school_count FROM students WHERE school_id IS NULL
UNION ALL
SELECT 'fee_types', COUNT(*) FROM fee_types WHERE school_id IS NULL
UNION ALL
SELECT 'payments', COUNT(*) FROM payments WHERE school_id IS NULL
UNION ALL
SELECT 'subscriptions', COUNT(*) FROM subscriptions WHERE school_id IS NULL
UNION ALL
SELECT 'notifications', COUNT(*) FROM notifications WHERE school_id IS NULL
UNION ALL
SELECT 'reminder_logs', COUNT(*) FROM reminder_logs WHERE school_id IS NULL;

-- 10. Schools without any admin
SELECT s.id, s.name
FROM schools s
LEFT JOIN admins a ON s.id = a.school_id
GROUP BY s.id, s.name
HAVING COUNT(a.id) = 0;

-- 11. V3: fee_types with amount <= 0
SELECT id, school_id, name, amount
FROM fee_types
WHERE amount <= 0;

-- 12. V3: subscriptions with amount < 0
SELECT id, school_id, billing_month, billing_year, amount
FROM subscriptions
WHERE amount < 0;

-- 13. V3: payments with payment_month outside 1..12
SELECT id, tx_ref, payment_month, payment_year
FROM payments
WHERE payment_month IS NOT NULL AND (payment_month < 1 OR payment_month > 12);

-- 14. V3: subscriptions with billing_month outside 1..12
SELECT id, school_id, billing_month, billing_year
FROM subscriptions
WHERE billing_month IS NOT NULL AND (billing_month < 1 OR billing_month > 12);

-- 15. V6 Backfill: PAID payments with orphan student_id or fee_type_id (cannot be backfilled into student_charges)
SELECT p.id, p.tx_ref, p.student_id, p.fee_type_id
FROM payments p
LEFT JOIN students s ON p.student_id = s.id
LEFT JOIN fee_types f ON p.fee_type_id = f.id
WHERE p.status = 'PAID' AND (s.id IS NULL OR f.id IS NULL);
```

*Proof of execution*: Automated in test `testPreFlightQueriesOnV1Database` in `MigrationRehearsalIT`.

---

## 4. Post-Migration Verification Queries (Executes on Fully Migrated Database)

```sql
-- 1. Verify Flyway migration chain completion
SELECT version, description, success, installed_on
FROM flyway_schema_history
ORDER BY installed_rank;

-- 2. Verify all student_charges satisfy ledger invariants
SELECT count(*) AS invalid_charge_math_count
FROM student_charges
WHERE amount_due <> (base_amount - discount_amount + late_fee_amount)
   OR amount_paid > amount_due;
-- Expected: 0

-- 3. Verify school_payment_settings columns
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'school_payment_settings'
  AND column_name IN ('due_dates_enabled', 'due_date_day_of_month', 'late_fee_enabled', 'early_discount_enabled', 'reminder_days_before_due')
ORDER BY column_name;

-- 4. Verify constraints on school_payment_settings and school_fee_settings
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conname IN ('chk_sps_due_date_day_of_month', 'chk_sps_due_dates_enabled_due_day', 'chk_sps_late_fee_requires_due_dates', 'chk_school_fee_settings_min_max')
ORDER BY conname;

-- 5. Verify Step 6C tables exist
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('school_fee_settings', 'platform_fee_ledger', 'student_charges', 'charge_adjustments', 'student_discounts')
ORDER BY table_name;
```

*Proof of execution*: Automated in test `testPostMigrationVerificationQueries` in `MigrationRehearsalIT`.
