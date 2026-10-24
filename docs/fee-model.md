# Fee Model Architecture & Charge Ledger (Phase 11 Step 6A & 6B)

## 1. Overview

The Student Charge Ledger (`student_charges`) is the immutable snapshot foundation of the SchoolPay billing engine.
Prior to Step 6A, outstanding amounts and fee statuses were dynamically calculated on-the-fly by comparing `fee_type.amount` against payments. This dynamic calculation posed severe accounting risks:
- Changing a fee type's amount retroactively modified past unpaid amounts.
- Inability to record discounts, partial payments, or fee waivers without altering global fee settings.
- N+1 database queries on reporting dashboards.

The `student_charges` table introduces an immutable ledger where every student owes a discrete, recorded snapshot per fee type, month, and year.

In **Step 6B**, the ledger is enhanced with:
- **Partial Payments**: Per-school toggle (`allow_partial_payments`) and optional minimum amount (`min_partial_amount`).
- **Discounts & Adjustments**: Append-only `charge_adjustments` table (`DISCOUNT`, `LATE_FEE`, `WAIVER`).
- **Sibling Rules**: Multi-child family discount applied automatically to `TUITION` fees based on normalized phone numbers (+251).
- **Stacking Policy**: Off by default (single largest discount applies) or optionally enabled per school.
- **Privacy Enforcement**: Hardship and scholarship reasons/notes are strictly private to administrators and never leaked to parents, SMS, logs, or payment receipts.
- **Non-Retroactivity with Recalculation**: Changes to settings or discounts apply only to future charges; existing unpaid charges can be updated via an atomic recalculation preview and apply API with 409 conflict detection.

---

## 2. Charge Lifecycle & State Machine

```mermaid
stateDiagram-v2
    [*] --> UNPAID: ensureCharge / Scheduled Generation
    UNPAID --> PAID: applyPayment (Full payment)
    UNPAID --> PARTIAL: applyPayment (Partial payment)
    PARTIAL --> PAID: applyPayment (Remaining balance settled)
    UNPAID --> WAIVED: Discount / Waiver covers 100% of base_amount
    UNPAID --> CANCELLED: Student Inactive / Rule Change
    PARTIAL --> [*]
    PAID --> [*]
    WAIVED --> [*]
    CANCELLED --> [*]
```

### Invariants & Math
1. **Mathematical Balance Formula**:
   $$\text{amount\_due} = \text{base\_amount} - \text{discount\_amount} + \text{late\_fee\_amount}$$
   $$\text{balance} = \text{amount\_due} - \text{amount\_paid}$$
2. **Rounding Mode**: All money math uses `BigDecimal`, scale 2, and `RoundingMode.HALF_UP`. Currency is Ethiopian Birr (ETB).
3. **Deterministic Status**:
   - $\text{amount\_due} = 0 \rightarrow \text{WAIVED}$
   - $\text{amount\_paid} = 0 \rightarrow \text{UNPAID}$
   - $0 < \text{amount\_paid} < \text{amount\_due} \rightarrow \text{PARTIAL}$
   - $\text{amount\_paid} \ge \text{amount\_due} \rightarrow \text{PAID}$
4. **Append-Only Adjustments**: `student_charges.discount_amount` is equal to the sum of adjustments in `charge_adjustments` where `type = 'DISCOUNT'`. Corrections and recalculations insert new adjustment rows.
5. **Idempotency & Replay Protection**:
   - `payments.applied_to_charge`: Set atomically to `true` upon application to prevent duplicate webhook applications.
   - `idx_payments_unique_pending_charge`: Partial unique index on `payments (charge_id) WHERE status = 'PENDING'` ensures at most one pending online checkout per charge.

---

## 3. Sibling Discounts & Stacking Policy

### Sibling Discount Rules
- **Applicable Fee Types**: Sibling discounts apply **strictly** to `TUITION` fee types (`FeeType.getType().equalsIgnoreCase("TUITION")`). Transportation (`BUS`) or other auxiliary fees never receive sibling discounts.
- **Family Grouping**: Active students within the same school sharing the exact same canonical parent phone number (E.164: `+251XXXXXXXXX`).
- **Ordering**: Sibling order is determined strictly by enrollment timestamp: `ORDER BY created_at ASC, id ASC`.
  - Child 1: 0% sibling discount (eldest / first enrolled).
  - Child 2: `sibling_2nd_percent` (e.g., 10%).
  - Child 3+: `sibling_3rd_plus_percent` (e.g., 20%).
- **Sibling Exclusion**: If `student.exclude_from_sibling_discount == true`, the student is excluded from discounts and from sibling position counts.

### Discount Stacking Policy
- **Stacking OFF (Default)**: If a student qualifies for multiple discounts (e.g., 10% sibling discount and a 15% scholarship), only the **single largest discount** applies (15%).
- **Stacking ON (`allow_discount_stacking = true`)**: All qualifying discounts are additive (10% + 15% = 25%).
- **Cap**: The total discount cannot exceed `base_amount`. `amount_due` is capped at a minimum of `0.00`.

---

## 4. Privacy & Data Security

> [!IMPORTANT]
> **Strict Student Privacy Rule**:
> Notes, internal explanations, and reason codes regarding scholarships or hardships (e.g., "orphan assistance", "poverty support", "family hardship") are strictly confidential.

- **Storage**: Free-text notes are sanitized and capped at 200 characters.
- **Parent Isolation**: The parent API endpoints (`/api/parent/**`) and parent SMS notifications return only final due amounts, paid amounts, and remaining balances. Private notes or scholarship reasons are never returned.
- **Log & Audit Protection**: Logging and Sentry payloads must never log scholarship/hardship free-text notes.

---

## 5. Non-Retroactivity & Charge Recalculation

All changes to fee amounts, sibling discounts, or student scholarships are **forward-looking only**:
- Generation of new monthly charges snapshots current settings.
- Changing settings or adding a discount never touches past charges or existing paid/unpaid charges.

### Controlled Recalculation Workflow
When an administrator modifies a policy and wishes to apply it to an ongoing month:
1. **Preview (`POST /api/admin/charges/recalculate/preview?month=M&year=Y`)**:
   - Runs a dry-run calculation against active students and existing charges.
   - Returns a structured breakdown: affected charge count, total net ETB change, family grouping tree, and individual charge diffs (`currentDue`, `newDue`, `delta`, `currentStatus`, `newStatus`).
2. **Apply (`POST /api/admin/charges/recalculate/apply`)**:
   - The admin sends `expectedAffectedCount` and `expectedTotalChange`.
   - If payments or charges changed in the interim, the API aborts and returns `409 Conflict`, requiring the administrator to review an updated preview before applying.
   - Recalculation only modifies `UNPAID` or `PARTIAL` charges where `newDue >= amountPaid`. `PAID` charges are permanently immutable.

---

## 6. Pre-Flight, Verification & Rollback SQL

### A. Pre-Flight Read-Only Validation (Run Before Migration)
```sql
-- 1. Check for duplicate pending payments on the same charge
SELECT charge_id, COUNT(*)
FROM payments
WHERE status = 'PENDING' AND charge_id IS NOT NULL
GROUP BY charge_id
HAVING COUNT(*) > 1;

-- 2. Verify all existing charges satisfy ledger math
SELECT COUNT(*)
FROM student_charges
WHERE amount_due <> (base_amount - discount_amount + late_fee_amount)
   OR amount_paid > amount_due;

-- 3. Verify all student parent phone numbers can be inspected
SELECT COUNT(*)
FROM students
WHERE parent_phone IS NULL OR parent_phone = '';
```

### B. Post-Migration Verification SQL (Run After V7 Applies)
```sql
-- 1. Verify V7 schema migration entry
SELECT version, description, success, installed_on
FROM flyway_schema_history
WHERE version = '7';

-- 2. Verify applied_to_charge backfill
SELECT status, applied_to_charge, COUNT(*)
FROM payments
WHERE charge_id IS NOT NULL
GROUP BY status, applied_to_charge;

-- 3. Verify school_payment_settings defaults
SELECT school_id, allow_partial_payments, sibling_discount_enabled, allow_discount_stacking
FROM school_payment_settings;

-- 4. Verify RLS policies are enabled on all 3 new tables
SELECT tablename, rowsecurity
FROM pg_tables
WHERE tablename IN ('charge_adjustments', 'student_discounts', 'school_payment_settings');
```

### C. Safe Non-Destructive Rollback Procedure (Zero Data Loss)
> [!IMPORTANT]
> **NO DROP TABLE. NO EDITING `flyway_schema_history`.**
> Dropping tables destroys created discount records, audit adjustments, and partial payment history.
> The production database schema is purely additive and backward-compatible with Step 6A and earlier backend containers.

#### Rollback Steps:
1. **Redeploy Previous Backend Image**:
   - Redeploy the previous backend release tag / container image (from Step 6A).
   - Set the following environment variable in the deployment container or `.env.production`:
     ```bash
     SPRING_FLYWAY_IGNORE_MIGRATION_PATTERNS=*:missing
     ```
   - This instructs Flyway to ignore migrations present in `flyway_schema_history` that are not present in the older jar's classpath (`V7` or `V8`), allowing the Step 6A application to boot cleanly without throwing Flyway migration validation errors.

2. **Database Schema State**:
   - Leave the database schema and tables (`charge_adjustments`, `student_discounts`, `school_payment_settings`) completely in place.
   - Do **NOT** drop columns or delete rows from `flyway_schema_history`.

3. **Orphaned Data Impact**:
   - If discounts or charge adjustments were created while the newer version was running, they will remain safely stored in the database.
   - The Step 6A application code does not read from `student_discounts` or `school_payment_settings`; it will simply read from `student_charges` (using `amount_due` and `amount_paid`), which remain valid and mathematically consistent.
   - Any payments made under partial payment rules (`PARTIAL` status) will continue to exist; Step 6A treats any charge with `amount_paid < amount_due` as unpaid.
   - No data is corrupted or lost. When the fix is redeployed, all created records will resume being active.
