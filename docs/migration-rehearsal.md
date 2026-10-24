# Migration Rehearsal Drill Procedure (Zero-Docker / Standalone PostgreSQL)

This document provides the exact rehearsal procedure to validate Flyway database migrations (`V1` through `V8`) before running them against the production database, specifically tailored for workstations and servers without Docker.

---

## 1. Prerequisites

- A machine with local PostgreSQL 16+ installed, or a free/staging Supabase project.
- Java 17+ and Maven (or `mvnw`).
- The latest decrypted database backup archive (or an existing baseline database dump).

---

## 2. Rehearsal Environment Setup

### Option A: Secondary Free Supabase Project
1. Create a temporary project in Supabase (e.g., `schoolpay-rehearsal`).
2. Obtain the transaction pooler or direct connection URI:
   ```bash
   export REHEARSAL_DB_URL="jdbc:postgresql://db.<rehearsal-id>.supabase.co:5432/postgres?sslmode=require"
   export REHEARSAL_DB_USER="postgres"
   export REHEARSAL_DB_PASSWORD="<rehearsal-db-password>"
   ```

### Option B: Local PostgreSQL Database (No Docker)
1. In `psql` or `pgAdmin`:
   ```sql
   CREATE DATABASE schoolpay_rehearsal;
   CREATE USER schoolpay_app WITH PASSWORD 'rehearsal_password';
   GRANT ALL PRIVILEGES ON DATABASE schoolpay_rehearsal TO postgres;
   ```
2. Export environment variables:
   ```bash
   export REHEARSAL_DB_URL="jdbc:postgresql://localhost:5432/schoolpay_rehearsal"
   export REHEARSAL_DB_USER="postgres"
   export REHEARSAL_DB_PASSWORD="postgres_password"
   ```

---

## 3. Baseline Restore and Pre-Flight Checks

1. Restore the production schema / backup into the rehearsal database:
   ```bash
   psql "$REHEARSAL_DB_URL" -f /path/to/production_dump.sql
   ```
2. Baseline the database at version 1 if restoring an unmigrated snapshot:
   ```bash
   # Or run Flyway baseline
   ./mvnw compile flyway:baseline \
     -Dflyway.url="$REHEARSAL_DB_URL" \
     -Dflyway.user="$REHEARSAL_DB_USER" \
     -Dflyway.password="$REHEARSAL_DB_PASSWORD" \
     -Dflyway.baselineVersion=1
   ```
3. Run the Pre-Flight Read-Only SQL (see `PreFlightMigrationIT` or Section 5 below) to verify data integrity.

---

## 4. Execute Migration Chain (V2..V8)

Run the backend application pointing to the rehearsal database:
```bash
SPRING_DATASOURCE_URL="$REHEARSAL_DB_URL" \
SPRING_DATASOURCE_USERNAME="$REHEARSAL_DB_USER" \
SPRING_DATASOURCE_PASSWORD="$REHEARSAL_DB_PASSWORD" \
APP_RLS_ENABLED=false \
./mvnw spring-boot:run
```
Flyway will automatically execute migrations `V2` through `V8` sequentially.

---

## 5. Post-Migration Verification Queries

Execute the post-migration verification suite in `psql`:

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

-- 3. Verify unique pending index and applied_to_charge backfill
SELECT status, applied_to_charge, count(*)
FROM payments
WHERE charge_id IS NOT NULL
GROUP BY status, applied_to_charge;

-- 4. Verify RLS policies and table permissions on new tables
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN ('charge_adjustments', 'student_discounts', 'school_payment_settings');

-- 5. Verify school payment settings columns exist
SELECT school_id, sibling_ordering, sibling_fee_categories, sibling_4th_plus_percent, staff_child_default_percent
FROM school_payment_settings
LIMIT 5;
```

---

## 6. Cleanup & Tear Down

Once all queries return 0 invalid records and verify successfully:
- For Supabase: Delete the temporary project in the Supabase Dashboard.
- For local PostgreSQL:
  ```sql
  DROP DATABASE schoolpay_rehearsal;
  ```
- **Sign-off**: Production migration is approved ONLY after this rehearsal script finishes with 0 errors.
