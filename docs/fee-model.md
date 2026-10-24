# Fee Model Architecture & Charge Ledger (Phase 11 Step 6A)

## 1. Overview

The Student Charge Ledger (`student_charges`) is the immutable snapshot foundation of the SchoolPay billing engine.
Prior to Step 6A, outstanding amounts and fee statuses were dynamically calculated on-the-fly by comparing `fee_type.amount` against payments. This dynamic calculation posed severe accounting risks:
- Changing a fee type's amount retroactively modified past unpaid amounts.
- Inability to record discounts, partial payments, or fee waivers without altering global fee settings.
- N+1 database queries on reporting dashboards.

The `student_charges` table introduces an immutable ledger where every student owes a discrete, recorded snapshot per fee type, month, and year.

---

## 2. Charge Lifecycle

```mermaid
stateDiagram-v2
    [*] --> UNPAID: ensureCharge / Scheduled Generation
    UNPAID --> PAID: applyPayment (Full payment)
    UNPAID --> PARTIAL: applyPayment (Future: Step 6B)
    PARTIAL --> PAID: applyPayment (Remaining balance)
    UNPAID --> WAIVED: Manual Admin Waiver (Future: Step 6B)
    UNPAID --> CANCELLED: Student Inactive / Rule Change
    PAID --> [*]
    WAIVED --> [*]
    CANCELLED --> [*]
```

### Invariants
1. **Immutable Snapshot**: `base_amount` captures `fee_type.amount` at charge creation. Subsequent changes to `fee_type.amount` never alter existing charges.
2. **Deterministic Status**:
   - `amount_paid = 0` $\rightarrow$ `UNPAID`
   - `0 < amount_paid < base_amount` $\rightarrow$ `PARTIAL` (Step 6B)
   - `amount_paid >= base_amount` $\rightarrow$ `PAID`
   - Explicit admin actions $\rightarrow$ `WAIVED`, `CANCELLED`
3. **Single Transactional Authority**: All charge balance updates occur strictly within `ChargeService.applyPayment` and `ensureCharge` under pessimistic row locking (`PESSIMISTIC_WRITE`).
4. **Tenant Safety**: Every charge record carries `school_id`. Queries strictly filter by `school_id`. Cross-tenant updates are rejected with `SecurityException`.
5. **Full Payment Guard (Step 6A)**: In Step 6A, only full payments are accepted. Any payment where `amount != (base_amount - amount_paid)` triggers an `AMOUNT_MISMATCH` entry in `payment_review_queue`, leaving the charge `UNPAID`.

---

## 3. Fee Applicability Engine (`FeeApplicabilityService`)

The `FeeApplicabilityService` is the single source of truth determining whether a student is subject to a fee type:

- **Active Check**: Both `student.status == StudentStatus.ACTIVE` and `feeType.active == true` are required.
- **Tuition Fees (`TUITION`)**: Applies to all active students in the school.
- **Transportation Fees (`BUS`)**: Applies only if `student.usesBus == true`.
- **Custom / Other Fees**: By default applies to all active students unless specialized rule handlers are registered.

---

## 4. How to Add a New Fee Rule

When adding new fee rules in future steps (e.g., Step 6B discounts, Step 6C late fees, activity fees):

1. **Update Applicability**:
   - In `FeeApplicabilityService.java`, add or extend the matching logic in `isApplicable(Student, FeeType)`.
2. **Adjust Snapshot Calculation**:
   - In `ChargeService.ensureCharge()`, calculate adjustments (e.g., sibling discount percent) to populate `discount_amount` or `base_amount`.
3. **Flyway Migration**:
   - Never alter past immutable ledger entries. If new columns or rules apply to future charges, add migration scripts with default values.
4. **Golden Regression Testing**:
   - Run `FeeModelGoldenRegressionTest` to guarantee existing snapshots and calculations remain strictly backward-compatible.

---

## 5. Scheduled Charge Generation

- **Schedule**: 1st day of every month at 03:00 `Africa/Addis_Ababa` time.
- **Concurrency Control**: Distributed PostgreSQL advisory lock (`7429183742L`) ensures only one cluster node executes generation.
- **Tenant Isolation**: Iterates through each active school within isolated try/catch boundaries; an error in one tenant cannot block or corrupt another.
- **Traceability**: All scheduled executions log under unique `jobRunId` MDC tokens.

---

## 6. Rollback Guidance (Operational Safety)

> [!WARNING]
> **DO NOT DROP `student_charges` ON PRODUCTION DURING APPLICATION ROLLBACK.**
> Dropping `student_charges` destroys foreign key references and payment links created after deployment. It is ONLY acceptable in catastrophic pre-launch scenarios where zero new payments were made, and only after taking a verified database backup.

### Safe Application Rollback Procedure
1. **Leave Database Schema In Place**:
   - The `student_charges` ledger table and `payments.charge_id` column are strictly additive and backwards-compatible. An older application version can run normally while these tables exist.
2. **Start Older Application Image with Flyway Ignore Pattern**:
   - When rolling back to an older backend image that lacks migration `V6` (or `V7`), set:
     ```bash
     SPRING_FLYWAY_IGNORE_MIGRATION_PATTERNS=*:missing
     ```
   - This prevents Flyway from failing on startup when it encounters migrations recorded in `flyway_schema_history` that do not exist in the older code binary.
3. **Emergency Destruction (Forbidden If New Payments Made)**:
   - If and only if no live payments have been processed and an explicit clean-slate DB rollback is mandated:
     ```bash
     # Take an immediate manual backup first:
     ./scripts/backup/backup-db.sh
     ```
     ```sql
     ALTER TABLE payments DROP COLUMN IF EXISTS charge_id;
     DROP TABLE IF EXISTS student_charges CASCADE;
     DELETE FROM flyway_schema_history WHERE version = '6';
     ```

