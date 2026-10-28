# Fee Model Architecture & Charge Ledger (Phase 11 Steps 6A, 6B & 6C)

## 1. Overview

The Student Charge Ledger (`student_charges`) is the immutable snapshot foundation of the SchoolPay billing engine.
Prior to Step 6A, outstanding amounts and fee statuses were dynamically calculated on-the-fly by comparing `fee_type.amount` against payments. This dynamic calculation posed severe accounting risks:
- Changing a fee type's amount retroactively modified past unpaid amounts.
- Inability to record discounts, partial payments, or fee waivers without altering global fee settings.
- N+1 database queries on reporting dashboards.

The `student_charges` table introduces an immutable ledger where every student owes a discrete, recorded snapshot per fee type, month, and year.

In **Step 6B**, the ledger was enhanced with:
- **Partial Payments**: Per-school toggle (`allow_partial_payments`) and optional minimum amount (`min_partial_amount`).
- **Discounts & Adjustments**: Append-only `charge_adjustments` table (`DISCOUNT`, `LATE_FEE`, `WAIVER`).
- **Sibling Rules**: Multi-child family discount applied automatically to `TUITION` fees based on normalized phone numbers (+251).
- **Stacking Policy**: Off by default (single largest discount applies) or optionally enabled per school.
- **Privacy Enforcement**: Hardship and scholarship reasons/notes are strictly private to administrators and never leaked to parents, SMS, logs, or payment receipts.
- **Non-Retroactivity with Recalculation**: Changes to settings or discounts apply only to future charges; existing unpaid charges can be updated via an atomic recalculation preview and apply API with 409 conflict detection.

In **Step 6C**, the ledger is expanded with:
- **Due Dates & Daily Late Fees**: Configurable due day of month (1-28), grace period days, flat or percentage late fee (applied at most once per charge), and administrative waiver workflow with audit logs.
- **Early-Payment Discounts**: Cutoff-based discount granted strictly when clearing the full outstanding balance prior to cutoff.
- **Platform Transaction Fee Accounting**: Super Admin configured fee modes (`NONE`, `ADDED_TO_PARENT`, `DEDUCTED_FROM_SCHOOL`), percent + flat fee with caps, immutable `platform_fee_ledger` recording `ACCRUED` on payment success and `VOIDED` on refunds, while preserving `Payment.amount` as the inviolable school principal.
- **Pre-Due Reminders**: Automated SMS reminders sent to parents 3 days before due date.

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

## 6. Due Dates, Late Fees & Waiver Flow

### Due Date Configuration
- Configured per school in `school_payment_settings`:
  - `due_date_enabled` (boolean, default `false`)
  - `due_date_day_of_month` (integer between 1 and 28; clamped if month is shorter)
- When enabled, charges generated by scheduled or manual generation receive an immutable `due_date = LocalDate.of(year, month, clampedDay)`.
- **Non-Retroactivity**: Charges created without a due date are never retroactively assigned one, fined, or discounted.

### Late Fee Policy & Engine
- Configured per school in `school_payment_settings`:
  - `late_fee_enabled` (boolean, default `false`)
  - `late_fee_type` (`FLAT` or `PERCENT`, default `FLAT`)
  - `late_fee_amount` (numeric, e.g. ETB 50.00 flat or 5.00%)
  - `late_fee_grace_days` (integer >= 0; late fee triggers strictly when `currentDate > due_date + grace_days`)
  - `late_fee_categories` (comma-separated string e.g. "TUITION,BUS", null or empty = all fee types)
- **Single Late Fee Invariant**: A late fee is applied **at most once per charge**. There is **no daily recurring accumulation** and no compounding.
- **Pending Payment Protection**: Charges with an in-flight online payment (`PENDING` status on CBE or Telebirr) are skipped by the daily late fee job until the payment completes or expires.
- **Daily Scheduler**: Runs every day at 01:00 Africa/Addis_Ababa protected by PostgreSQL transaction-level advisory lock (`pg_try_advisory_xact_lock(7429183743L)`).
- **Documented Design Decisions**:
  - **1-28 Due Day Limit**: `due_date_day_of_month` is strictly constrained between 1 and 28 (enforced by database constraint `chk_sps_due_date_day_of_month`). *Decision rationale*: Guarantees that every calendar month (including February in non-leap years) contains the configured day, preventing month-end clamping ambiguities and ensuring consistent monthly billing dates for schools and parents.
  - **01:00 EAT Daily Job**: The late fee evaluation job runs daily at 01:00 Africa/Addis_Ababa (`0 0 1 * * *`). *Decision rationale*: Executes past-due evaluation during off-peak hours immediately after the grace period deadline has elapsed, well before schools open and before the 07:30 pre-due reminder job fires, preventing concurrent write contention with day-to-day parent payments.

### Late Fee Waiver Flow
- Administrative action via `POST /api/admin/charges/{chargeId}/waive-late-fee`.
- Enforces:
  - School ownership (tenant isolation).
  - Charge must have `late_fee_amount > 0`.
  - Non-blank audit reason (min 5 characters).
- Execution:
  - Appends an adjustment row in `charge_adjustments` with `type = 'WAIVER'`, `source = 'ADMIN'`, `amount = late_fee_amount`, and reason.
  - Decrements charge `late_fee_amount` to 0.00.
  - Recomputes `amount_due = base_amount - discount_amount`.
  - Evicts dashboard caches and returns updated charge snapshot.

---

## 7. Early-Payment Discounts

### Configuration
- Configured per school in `school_payment_settings`:
  - `early_discount_enabled` (boolean, default `false`)
  - `early_discount_cutoff_days` (integer >= 1; cutoff is `due_date - cutoff_days`)
  - `early_discount_type` (`FLAT` or `PERCENT`, default `FLAT`)
  - `early_discount_amount` (numeric, e.g. ETB 50.00 or 5.00%)

### Full-Clearance Invariant
- An early-payment discount applies **strictly** when a payment clears the **entire outstanding balance** before or on the early discount cutoff date:
  $$\text{payment.amount} + \text{early\_discount} = \text{charge.amount\_due} - \text{charge.amount\_paid}$$
- **Partial Payment Exclusion**: Partial payments never receive an early-payment discount.

### Atomic Confirmation Workflow
1. At checkout creation, `EarlyPaymentCalculator` quotes `early_discount_amount` and sets payable principal `payment.amount = outstanding - early_discount`.
2. When the payment gateway confirms (`PAID`), `ChargeService.applyPayment` re-verifies that the payment clears the remaining balance.
3. It atomically inserts an adjustment into `charge_adjustments` with `type = 'DISCOUNT'`, `source = 'EARLY_PAYMENT'`, updates charge `discount_amount`, and transitions charge to `PAID`.

---

## 8. Platform Transaction Fee Accounting

### Super Admin Fee Policy
- Governed by `school_fee_settings`:
  - `platform_fee_mode`:
    - `NONE` (default): Zero platform fee.
    - `ADDED_TO_PARENT`: Fee added on top of payable amount at checkout. Parent pays `gross_amount = principal + platform_fee`. School receives 100% of principal.
    - `DEDUCTED_FROM_SCHOOL`: Fee deducted from payout. Parent pays `gross_amount = principal`. School settles `principal - platform_fee`.
  - `fee_percent` (numeric, e.g. 1.50%)
  - `fee_flat` (numeric, e.g. ETB 5.00)
  - `min_fee_cap` / `max_fee_cap` (optional boundaries)
- **Permissions**: Super Admin only can create or update fee settings. School Admins have read-only visibility.
- **Scope**: Platform fees apply strictly to digital payments (`TELEBIRR`, `CBE_BIRR`). Never applied to cash receipts, bank slips, or SaaS platform subscriptions.

### Principal Invariant & Double-Entry Ledger
- **Inviolable Principle**: `Payment.amount` is ALWAYS the school principal. It is never inflated or deflated.
- `gross_amount`: Total amount debited from the parent's wallet or account.
- `platform_fee_amount`: Platform transaction fee component.
- `platform_fee_ledger`: Append-only accounting ledger recording:
  - `status = 'ACCRUED'` when payment reaches `PAID`.
  - `status = 'VOIDED'` if payment is subsequently `REFUNDED`.

---

## 9. Pre-Flight, Verification & Rollback SQL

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

### B. Post-Migration Verification SQL (Run After V9 Applies)
```sql
-- 1. Verify V9 schema migration entry
SELECT version, description, success, installed_on
FROM flyway_schema_history
WHERE version = '9';

-- 2. Verify school_payment_settings Step 6C columns
SELECT school_id, due_date_enabled, due_date_day_of_month,
       late_fee_enabled, late_fee_type, late_fee_amount, late_fee_grace_days,
       early_discount_enabled, early_discount_cutoff_days, early_discount_amount
FROM school_payment_settings;

-- 3. Verify school_fee_settings defaults
SELECT school_id, fee_mode, fee_percent, fee_flat, min_fee_cap, max_fee_cap
FROM school_fee_settings;

-- 4. Verify RLS policies are enabled on new tables
SELECT tablename, rowsecurity
FROM pg_tables
WHERE tablename IN ('school_fee_settings', 'platform_fee_ledger');

-- 5. Verify payments table has gross_amount and platform_fee_amount backfilled
SELECT COUNT(*) AS unpopulated_payments
FROM payments
WHERE gross_amount IS NULL OR platform_fee_amount IS NULL;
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
