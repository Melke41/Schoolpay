# Fee Model Audit — Phase 11 Step 6A

## Overview
This document audits every place in the SchoolPay codebase that:
1. Determines whether a fee applies to a student (fee applicability: school, active flags, bus flag, grade, academic year).
2. Computes what a student owes or is expected to pay (expected amounts, fee status, reports, analytics, reminders, dashboard).

---

## 1. Entities & Fields Inspected

### `FeeType` (`com.schoolpay.model.FeeType`)
- `id`: Primary key
- `school`: School (tenant owner)
- `name`: Display name (e.g. "Grade 5 Tuition", "Bus Transport")
- `amount`: Current fee amount (`BigDecimal`, `NUMERIC(10,2)`)
- `type`: Category (`"TUITION"`, `"BUS"`)
- `academicYear`: Academic year label (e.g. `"2025/2026"`)
- `isActive`: Boolean flag

### `Student` (`com.schoolpay.model.Student`)
- `id`: Primary key
- `school`: School (tenant owner)
- `fullName`: Student full name
- `grade`: Class/Grade label (e.g. `"Grade 5"`, `"Grade 4"`)
- `parentName`, `parentPhone`: Contact info
- `hasBus`: Boolean flag indicating bus enrollment
- `isActive`: Boolean flag indicating enrollment status
- `parent`: Linked parent account (optional)

### `Payment` (`com.schoolpay.model.Payment`)
- `id`: Primary key
- `student`: Linked student
- `feeType`: Linked fee type
- `school`: School (tenant owner)
- `amount`: Paid amount (`BigDecimal`)
- `status`: `"PENDING"`, `"PAID"`, `"FAILED"`
- `paymentMethod`: `"TELEBIRR"`, `"CBE"`, `"CASH"`
- `txRef`: Transaction reference (unique, null for cash)
- `month`, `year`: Fee billing period (1–12, 4-digit year)
- `paidAt`: Timestamp when marked paid
- `recordedBy`: Admin who recorded cash payment

---

## 2. Inventory: Where Fee Applicability is Decided

Prior to Step 6A, fee applicability logic was duplicated across multiple services. The rule is:
- **Tenant Match**: `student.school_id == fee_type.school_id`
- **Active Flags**: `student.isActive == true` AND `feeType.isActive == true`
- **Bus Eligibility**: If `feeType.type == "BUS"`, the student must have `student.hasBus == true`. All other fee categories (such as `"TUITION"`) apply to all active students in that school.
- **Grade**: In the existing schema, `fee_types` does not have a foreign key or column for `grade`. The `fee_types.name` often names the grade (e.g. "Tuition Grade 5"), but filtering in the legacy code was based solely on `hasBus` and active status.
- **Months**: Recurring monthly fees recur for months 1–12 of the academic year.

### Code Locations:
1. `StudentService.java`:
   - `getStudentFeeStatus(Long studentId, Long schoolId)` (lines 304–310): filters `feeTypeRepository.findBySchoolIdAndIsActiveTrue(schoolId)` by `hasBus || !"BUS".equalsIgnoreCase(ft.getType())`.
2. `ParentService.java`:
   - `getParentDashboard(Long parentId)` (lines 59–66): retrieves active fee types for each student's school, filters by `hasBus || !"BUS".equalsIgnoreCase(ft.getType())`.
   - `getStudentFeeStatus(Long studentId, Long parentId)` (lines 142–150): checks student-parent relationship and filters active fee types by `hasBus || !"BUS".equalsIgnoreCase(ft.getType())`.
3. `ReportService.java`:
   - `generateFeeCollectionSummary(Long schoolId, Integer month, Integer year, String format)` (lines 1668–1676): iterates `activeStudents` x `activeFeeTypes`, applies `hasBus || !"BUS".equalsIgnoreCase(ft.getType())`.
   - `buildFeeCollectionSummaryPdf(...)` (lines 1751–1753): filters eligible student count per fee type using `Boolean.TRUE.equals(st.getHasBus()) || !"BUS".equalsIgnoreCase(ft.getType())`.
   - `buildFeeCollectionSummaryExcel(...)` (lines 1864–1866, lines 1940–1947): same filter for sheet 1 summary stats and sheet 2 class breakdown.
   - `generateOutstandingFeesReport(...)` (lines 1798–1815): filters applicable fee types per student by `hasBus || !"BUS".equalsIgnoreCase(ft.getType())`.
   - `generateClassLevelReport(...)` (lines 1464–1478): filters applicable fee types by `hasBus || !"BUS".equalsIgnoreCase(st.getHasBus())`.
4. `NotificationService.java`:
   - `sendBulkPaymentReminders(Long schoolId, Integer month, Integer year)` (lines 264–269): filters active fee types by `hasBus || !"BUS".equalsIgnoreCase(ft.getType())`.
   - `sendSingleStudentPaymentReminder(Long studentId, Long schoolId)` (lines 421–426): filters active fee types by `hasBus || !"BUS".equalsIgnoreCase(ft.getType())`.
5. Payment Gateways:
   - `PaymentService.recordCashPayment(CashPaymentRequest, Long, Long)` (lines 92–94): verifies `feeType.isActive`.
   - `TelebirrPaymentService.initializePayment(...)` (lines 78–80): verifies `feeType.isActive`.
   - `CbePaymentService.initializePayment(...)` (lines 75–77): verifies `feeType.isActive`.

**Consolidation**:
All applicability checks are now encapsulated in `FeeApplicabilityService.java` (`isApplicable(Student, FeeType)` and `getApplicableFeeTypes(Student, List<FeeType>)`).

---

## 3. Inventory: Where "Expected" / "Owed" Amount is Computed

1. **Student Fee Status** (`StudentService.getStudentFeeStatus`):
   - Computes `totalOwedThisMonth` by summing `ft.getAmount()` for all applicable fee types.
   - Checks `paymentRepository.findByStudentId(studentId)` for a `PAID` payment matching `month`, `year`, and `feeType.id`.
   - If paid, records `amountPaid = payment.amount`; if not, records status `"UNPAID"` and amount = `ft.getAmount()`.
2. **Parent Home & Child Status** (`ParentService.getParentDashboard`, `getStudentFeeStatus`):
   - Computes `totalOwed` by summing `ft.getAmount()` of applicable fee types.
   - Computes `totalPaid` by summing paid payment amounts for the current month.
   - Computes `totalOutstanding = max(0, totalOwed - totalPaid)`.
3. **Outstanding Fees Report** (`ReportService.generateOutstandingFeesReport`):
   - Computes total outstanding amount by iterating each active student, finding applicable fee types with no matching `PAID` payment for that month/year, and summing `ft.getAmount()`.
4. **Fee Collection Summary Report** (`ReportService.generateFeeCollectionSummary`):
   - Computes `totalExpected` as sum of `ft.getAmount()` across eligible active students.
   - Computes `totalCollected` as sum of `payment.amount` for all `PAID` payments in that month/year.
   - Computes `collectionRate = (totalCollected / totalExpected) * 100`.
5. **School Analytics** (`AnalyticsService.getSchoolAnalytics`):
   - Computes active students via `countBySchoolIdAndIsActiveTrue`.
   - Computes students paid this month via `countDistinctStudentsPaid(schoolId, month, year)`.
   - Computes collection rate as `(studentsPaidThisMonth / activeStudents) * 100`.
   - Monthly trend aggregates collections directly from `payments`.
6. **Dashboard Stats** (`DashboardService.getDashboardStats`):
   - Computes `activeStudents` count.
   - Computes `distinctStudentsPaidThisMonth` from `PAID` payments for `currentMonth` and `currentYear`.
   - Computes `unpaidThisMonth = max(0, activeStudents - distinctStudentsPaidThisMonth)`.
   - Computes `collectedThisMonth`, `tuitionCollected`, and `busCollected` from `PAID` payments.
7. **Payment Reminders** (`NotificationService.sendBulkPaymentReminders`, `sendSingleStudentPaymentReminder`):
   - Finds unpaid fee types for each student in the given month/year and sums `ft.getAmount()` as `totalOutstanding`.

---

## 4. Assumptions & Scope
1. **Recurring Monthly Fees**: In Step 6A, all active fee types (`TUITION`, `BUS`) are recurring monthly charges (months 1–12). One-time fees (registration, graduation, exam fees) are out of scope for 6A.
2. **Single Immutable Snapshot**: When a charge is generated or ensured for a student + fee type + month + year, `base_amount` and `amount_due` are locked to `fee_type.amount` at that moment. Subsequent changes to `fee_type.amount` will NOT modify existing charges.
3. **Full Payments Only in 6A**: In 6A, every payment must exactly equal the charge's `amount_due`. Partial payments, discounts, and late fees will be enabled in Steps 6B and 6C. Any payment amount mismatch is routed to the review queue (`AMOUNT_MISMATCH`).
4. **Legacy Duplicate Payments**: If the historical database contains multiple `PAID` payments for the same student + fee type + month + year, the earliest payment is linked to the newly generated charge. Subsequent duplicate payments remain with `charge_id = NULL` and the migration does NOT fail.
