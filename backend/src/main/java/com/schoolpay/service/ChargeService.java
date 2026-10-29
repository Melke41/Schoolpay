package com.schoolpay.service;

import com.schoolpay.annotation.CrossTenantAccess;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.util.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Single source of truth for student charge generation and updates.
 *
 * Invariants:
 * 1. student_charges money fields change ONLY through ChargeService.
 * 2. base_amount is an immutable snapshot of fee_type.amount at charge creation.
 * 3. In Step 6A only full payments exist. Payment amount != outstanding routes to review queue.
 */
@Service
@RequiredArgsConstructor
@Slf4j
@CrossTenantAccess(reason = "Cross-tenant verification in ensureCharge and applyPayment to enforce tenant boundaries and handle scheduled multi-school runs")
public class ChargeService {

    private static final long ADVISORY_LOCK_KEY = 7429183742L;

    private final StudentChargeRepository studentChargeRepository;
    private final StudentRepository studentRepository;
    private final FeeTypeRepository feeTypeRepository;
    private final SchoolRepository schoolRepository;
    private final PaymentRepository paymentRepository;
    private final PaymentReviewQueueRepository paymentReviewQueueRepository;
    private final FeeApplicabilityService feeApplicabilityService;
    private final JdbcTemplate jdbcTemplate;
    private final ObjectProvider<DashboardService> dashboardServiceProvider;
    private final AdvisoryLockService advisoryLockService;
    private final StudentDiscountRepository studentDiscountRepository;
    private final SchoolPaymentSettingsRepository schoolPaymentSettingsRepository;
    private final ChargeAdjustmentRepository chargeAdjustmentRepository;
    private final SiblingDiscountService siblingDiscountService;
    private final org.springframework.transaction.PlatformTransactionManager transactionManager;

    /**
     * Idempotently ensures a charge exists for student + feeType + month + year.
     * Takes an immutable snapshot of feeType.amount as base_amount.
     *
     * Inactive student, inactive fee type, or non-bus student for bus fee get no charge (returns null).
     * Enforces that schoolId matches both student and feeType.
     */
    @Transactional
    public StudentCharge ensureCharge(Long schoolId, Long studentId, Long feeTypeId, Integer month, Integer year) {
        if (schoolId == null || studentId == null || feeTypeId == null || month == null || year == null) {
            throw new IllegalArgumentException("All parameters for ensureCharge must be non-null");
        }

        Student student = studentRepository.findById(studentId)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found: " + studentId));
        if (student.getSchool() == null || !student.getSchool().getId().equals(schoolId)) {
            throw new IllegalArgumentException("Student school ID does not match provided school ID: " + schoolId);
        }

        FeeType feeType = feeTypeRepository.findById(feeTypeId)
                .orElseThrow(() -> new ResourceNotFoundException("Fee type not found: " + feeTypeId));
        if (feeType.getSchool() == null || !feeType.getSchool().getId().equals(schoolId)) {
            throw new IllegalArgumentException("FeeType school ID does not match provided school ID: " + schoolId);
        }

        // Applicability check: inactive student, inactive fee type, or non-bus student get no charge
        if (!feeApplicabilityService.isApplicable(student, feeType)) {
            return null;
        }

        // Fast path: check if charge already exists
        Optional<StudentCharge> existing = studentChargeRepository
                .findBySchoolIdAndStudentIdAndFeeTypeIdAndMonthAndYear(schoolId, studentId, feeTypeId, month, year);
        if (existing.isPresent()) {
            return existing.get();
        }

        BigDecimal snapshotAmount = feeType.getAmount() != null ? feeType.getAmount() : BigDecimal.ZERO;

        // Check if there is already an existing PAID payment (e.g. from historical data or direct test seed)
        Optional<Payment> existingPaidPayment = paymentRepository
                .findFirstByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(studentId, feeTypeId, month, year, "PAID");

        if (existingPaidPayment.isPresent()) {
            Payment p = existingPaidPayment.get();
            BigDecimal paidAmt = p.getAmount() != null ? p.getAmount() : snapshotAmount;
            String sql = "INSERT INTO student_charges (" +
                    "school_id, student_id, fee_type_id, month, year, " +
                    "base_amount, discount_amount, late_fee_amount, amount_due, amount_paid, " +
                    "status, version, created_at, updated_at" +
                    ") VALUES (?, ?, ?, ?, ?, ?, 0.00, 0.00, ?, ?, 'PAID', 0, NOW(), NOW()) " +
                    "ON CONFLICT (student_id, fee_type_id, month, year) DO NOTHING";
            jdbcTemplate.update(sql, schoolId, studentId, feeTypeId, month, year, paidAmt, paidAmt, paidAmt);
            StudentCharge charge = studentChargeRepository
                    .findBySchoolIdAndStudentIdAndFeeTypeIdAndMonthAndYear(schoolId, studentId, feeTypeId, month, year)
                    .orElse(null);
            if (charge != null && p.getCharge() == null) {
                p.setCharge(charge);
                p.setAppliedToCharge(true);
                paymentRepository.save(p);
            }
            return charge;
        }

        // Evaluate discounts at charge creation time (snapshot)
        List<com.schoolpay.fee.DiscountCandidate> candidates = new ArrayList<>();
        if (studentDiscountRepository != null) {
            List<StudentDiscount> studentDiscounts = studentDiscountRepository
                    .findByStudentIdAndSchoolIdAndActiveTrue(studentId, schoolId);
            for (StudentDiscount sd : studentDiscounts) {
                boolean periodMatches = (sd.getStartYear() < year || (sd.getStartYear().equals(year) && sd.getStartMonth() <= month))
                        && (sd.getEndYear() == null || (sd.getEndYear() > year || (sd.getEndYear().equals(year) && sd.getEndMonth() >= month)));
                if (!periodMatches) continue;

                boolean feeTypeMatches = (sd.getFeeType() != null && sd.getFeeType().getId().equals(feeTypeId))
                        || (sd.getFeeType() == null && "TUITION".equalsIgnoreCase(feeType.getType()));
                if (!feeTypeMatches) continue;

                candidates.add(com.schoolpay.fee.DiscountCandidate.builder()
                        .source(AdjustmentSource.STUDENT_DISCOUNT)
                        .discountType(sd.getDiscountType())
                        .value(sd.getValue())
                        .reasonCode(sd.getReasonCode().name())
                        .note(sd.getNote())
                        .studentDiscountId(sd.getId())
                        .build());
            }
        }

        if (siblingDiscountService != null) {
            Optional<com.schoolpay.fee.DiscountCandidate> siblingCandidate = siblingDiscountService
                    .evaluateSiblingDiscount(student, feeType);
            siblingCandidate.ifPresent(candidates::add);
        }

        boolean allowStacking = false;
        SchoolPaymentSettings schoolSettings = null;
        if (schoolPaymentSettingsRepository != null) {
            schoolSettings = schoolPaymentSettingsRepository.findBySchoolId(schoolId).orElse(null);
            if (schoolSettings != null && Boolean.TRUE.equals(schoolSettings.getAllowDiscountStacking())) {
                allowStacking = true;
            }
        }

        com.schoolpay.fee.DiscountCalculationResult calcResult = com.schoolpay.fee.DiscountCalculator
                .calculate(snapshotAmount, candidates, allowStacking);
        BigDecimal discountAmount = calcResult.getDiscountTotal();
        BigDecimal amountDue = calcResult.getAmountDue();
        String initialStatus = amountDue.compareTo(BigDecimal.ZERO) == 0 ? "WAIVED" : "UNPAID";

        LocalDate dueDate = null;
        if (schoolSettings != null && Boolean.TRUE.equals(schoolSettings.getDueDatesEnabled()) && schoolSettings.getDueDayOfMonth() != null) {
            dueDate = com.schoolpay.fee.DueDateCalculator.calculateDueDate(year, month, schoolSettings.getDueDayOfMonth());
        }

        // Idempotent atomic insert for charge (ON CONFLICT DO NOTHING)
        String sql = "INSERT INTO student_charges (" +
                "school_id, student_id, fee_type_id, month, year, " +
                "base_amount, discount_amount, late_fee_amount, amount_due, amount_paid, " +
                "status, due_date, version, created_at, updated_at" +
                ") VALUES (?, ?, ?, ?, ?, ?, ?, 0.00, ?, 0.00, ?, ?, 0, NOW(), NOW()) " +
                "ON CONFLICT (student_id, fee_type_id, month, year) DO NOTHING";

        jdbcTemplate.update(sql, schoolId, studentId, feeTypeId, month, year,
                snapshotAmount, discountAmount, amountDue, initialStatus,
                dueDate != null ? java.sql.Date.valueOf(dueDate) : null);

        StudentCharge charge = studentChargeRepository
                .findBySchoolIdAndStudentIdAndFeeTypeIdAndMonthAndYear(schoolId, studentId, feeTypeId, month, year)
                .orElseThrow(() -> new IllegalStateException("Failed to load or insert charge for student " + studentId));

        // Write discount adjustments in the same transaction
        if (chargeAdjustmentRepository != null && !calcResult.getAdjustments().isEmpty()) {
            List<ChargeAdjustment> existingAdjustments = chargeAdjustmentRepository.findByChargeId(charge.getId());
            if (existingAdjustments.isEmpty()) {
                for (com.schoolpay.fee.AdjustmentItem item : calcResult.getAdjustments()) {
                    chargeAdjustmentRepository.save(ChargeAdjustment.builder()
                            .school(student.getSchool())
                            .charge(charge)
                            .type(item.getType())
                            .amount(item.getAmount())
                            .source(item.getSource())
                            .reasonCode(item.getReasonCode())
                            .note(item.getNote())
                            .build());
                }
            }
        }

        return charge;
    }

    /**
     * Generates or ensures charges for all active students and applicable fee types for a given month and year.
     */
    @Transactional
    public int generateChargesForMonth(Long schoolId, Integer month, Integer year) {
        List<Student> activeStudents = studentRepository.findBySchoolIdAndIsActiveTrue(schoolId);
        List<FeeType> activeFeeTypes = feeTypeRepository.findBySchoolIdAndIsActiveTrue(schoolId);

        int count = 0;
        for (Student student : activeStudents) {
            for (FeeType feeType : activeFeeTypes) {
                if (feeApplicabilityService.isApplicable(student, feeType)) {
                    StudentCharge charge = ensureCharge(schoolId, student.getId(), feeType.getId(), month, year);
                    if (charge != null) {
                        count++;
                    }
                }
            }
        }
        log.info("Generated/ensured {} charges for school {} in period {}/{}", count, schoolId, month, year);
        if (count > 0) {
            DashboardService dashboardService = dashboardServiceProvider.getIfAvailable();
            if (dashboardService != null) {
                dashboardService.evictDashboardCache(schoolId);
            }
        }
        return count;
    }

    /**
     * Scheduled job on 1st of each month at 03:00 Africa/Addis_Ababa.
     * Generates charges for all ACTIVE and TRIAL schools.
     */
    @Scheduled(cron = "0 0 3 1 * ?", zone = "Africa/Addis_Ababa")
    public void runMonthlyChargeGeneration() {
        boolean lockAcquired = advisoryLockService.tryLock(ADVISORY_LOCK_KEY);

        if (!lockAcquired) {
            log.info("Advisory lock {} held by another instance. Skipping monthly charge generation.", ADVISORY_LOCK_KEY);
            return;
        }

        String jobRunId = UUID.randomUUID().toString();
        MDC.put("jobRunId", jobRunId);
        try {
            LocalDate now = LocalDate.now();
            int month = now.getMonthValue();
            int year = now.getYear();

            log.info("Starting monthly charge generation job {} for period {}/{}", jobRunId, month, year);

            List<School> schools = schoolRepository.findAll().stream()
                    .filter(s -> "ACTIVE".equalsIgnoreCase(s.getSubscriptionStatus()) || "TRIAL".equalsIgnoreCase(s.getSubscriptionStatus()))
                    .collect(Collectors.toList());

            org.springframework.transaction.support.TransactionTemplate txTemplate =
                    new org.springframework.transaction.support.TransactionTemplate(transactionManager);
            txTemplate.setPropagationBehavior(org.springframework.transaction.TransactionDefinition.PROPAGATION_REQUIRES_NEW);

            for (School school : schools) {
                try {
                    TenantContext.setCurrentSchoolId(school.getId());
                    MDC.put("schoolId", String.valueOf(school.getId()));
                    txTemplate.execute(status -> {
                        generateChargesForMonth(school.getId(), month, year);
                        return null;
                    });
                } catch (Exception e) {
                    log.error("Failed to generate charges for school {}: {}", school.getId(), e.getMessage(), e);
                } finally {
                    TenantContext.clear();
                    MDC.remove("schoolId");
                }
            }
            log.info("Completed monthly charge generation job {}", jobRunId);
        } finally {
            MDC.remove("jobRunId");
            advisoryLockService.unlock(ADVISORY_LOCK_KEY);
        }
    }

    /**
     * Applies a payment to a charge.
     * Must be called in the same transaction as payment state transition to PAID.
     * Acquires a pessimistic row lock on the charge.
     *
     * In 6B: amount_paid += payment.amount; status PARTIAL or PAID.
     * An amount above outstanding goes to the review queue (AMOUNT_MISMATCH), charge untouched.
     * Idempotent for repeated webhooks.
     */
    @Transactional
    public boolean applyPayment(Long chargeId, Long paymentId) {
        if (chargeId == null || paymentId == null) {
            throw new IllegalArgumentException("chargeId and paymentId must not be null");
        }

        // Pessimistic row lock
        StudentCharge charge = studentChargeRepository.findByIdWithLock(chargeId)
                .orElseThrow(() -> new ResourceNotFoundException("Charge not found: " + chargeId));

        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment not found: " + paymentId));

        BigDecimal outstanding = charge.getAmountDue().subtract(charge.getAmountPaid());

        // Idempotency: if this payment has already been applied, or charge is already PAID and this payment is linked
        if (Boolean.TRUE.equals(payment.getAppliedToCharge())) {
            log.info("Payment {} has already been applied to charge {}. Idempotent no-op.", paymentId, chargeId);
            return true;
        }
        if (ChargeStatus.PAID.equals(charge.getStatus())) {
            if (payment.getCharge() != null && payment.getCharge().getId().equals(charge.getId())
                    && ("PAID".equalsIgnoreCase(payment.getStatus()) || "SUCCESS".equalsIgnoreCase(payment.getStatus()))) {
                log.info("Charge {} is already PAID for payment {}. Idempotent no-op.", chargeId, paymentId);
                return true;
            }
        }

        // Early payment discount verification and atomic application
        BigDecimal earlyDiscount = payment.getEarlyDiscountAmount() != null ? payment.getEarlyDiscountAmount() : BigDecimal.ZERO;
        if (earlyDiscount.compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal expectedTotalToClear = payment.getAmount().add(earlyDiscount);
            if (expectedTotalToClear.compareTo(outstanding) != 0 || "EXPIRED".equalsIgnoreCase(payment.getStatus())) {
                log.warn("Early discount quote mismatch on charge {}: outstanding is ETB {} but expected is ETB {}. Routing to review queue.",
                        chargeId, outstanding, expectedTotalToClear);

                paymentReviewQueueRepository.save(PaymentReviewQueue.builder()
                        .payment(payment)
                        .txRef(payment.getTxRef())
                        .reason("AMOUNT_MISMATCH")
                        .details(String.format(Locale.US, "Early discount quote mismatch: outstanding is ETB %.2f but quote expected ETB %.2f",
                                outstanding, expectedTotalToClear))
                        .status("OPEN")
                        .build());
                return false;
            }

            // Write early payment discount adjustment atomically
            if (chargeAdjustmentRepository != null) {
                chargeAdjustmentRepository.save(ChargeAdjustment.builder()
                        .school(charge.getSchool())
                        .charge(charge)
                        .type(AdjustmentType.DISCOUNT)
                        .amount(earlyDiscount)
                        .source(AdjustmentSource.EARLY_PAYMENT)
                        .reasonCode("EARLY_PAYMENT_DISCOUNT")
                        .note("Early payment discount applied at confirmation")
                        .build());
            }

            // Update charge discount and amount_due
            charge.setDiscountAmount(charge.getDiscountAmount().add(earlyDiscount));
            charge.setAmountDue(charge.getBaseAmount().subtract(charge.getDiscountAmount()).add(charge.getLateFeeAmount()));
            outstanding = charge.getAmountDue().subtract(charge.getAmountPaid());
        }

        // Amount verification: payment amount cannot exceed outstanding balance
        if (payment.getAmount() == null || payment.getAmount().compareTo(BigDecimal.ZERO) <= 0
                || payment.getAmount().compareTo(outstanding) > 0) {
            log.warn("Payment amount exceeds outstanding for charge {}: outstanding is ETB {} but payment is ETB {}. Routing to review queue.",
                    chargeId, outstanding, payment.getAmount());

            paymentReviewQueueRepository.save(PaymentReviewQueue.builder()
                    .payment(payment)
                    .txRef(payment.getTxRef())
                    .reason("AMOUNT_MISMATCH")
                    .details(String.format(Locale.US, "Payment amount exceeds outstanding balance: outstanding is ETB %.2f but payment amount is ETB %.2f",
                            outstanding, payment.getAmount() != null ? payment.getAmount() : BigDecimal.ZERO))
                    .status("OPEN")
                    .build());

            return false;
        }

        // If payment is less than outstanding, verify that partial payments are enabled and meet minimum
        if (payment.getAmount().compareTo(outstanding) < 0) {
            SchoolPaymentSettings settings = schoolPaymentSettingsRepository != null && charge.getSchool() != null
                    ? schoolPaymentSettingsRepository.findBySchoolId(charge.getSchool().getId()).orElse(null)
                    : null;
            boolean allowPartial = settings != null && Boolean.TRUE.equals(settings.getAllowPartialPayments());
            BigDecimal minPartial = (settings != null && settings.getMinPartialAmount() != null)
                    ? settings.getMinPartialAmount()
                    : BigDecimal.ZERO;

            if (!allowPartial || payment.getAmount().compareTo(minPartial) < 0) {
                log.warn("Partial payment not allowed or below minimum for charge {}: amount is ETB {}, min is ETB {}, allowPartial={}",
                        chargeId, payment.getAmount(), minPartial, allowPartial);

                paymentReviewQueueRepository.save(PaymentReviewQueue.builder()
                        .payment(payment)
                        .txRef(payment.getTxRef())
                        .reason("AMOUNT_MISMATCH")
                        .details(String.format(Locale.US, "Partial payment not permitted: charge outstanding is ETB %.2f but payment amount is ETB %.2f",
                                outstanding, payment.getAmount()))
                        .status("OPEN")
                        .build());

                return false;
            }
        }

        // Apply payment (full or partial)
        BigDecimal newAmountPaid = charge.getAmountPaid().add(payment.getAmount()).setScale(2, RoundingMode.HALF_UP);
        charge.setAmountPaid(newAmountPaid);
        if (newAmountPaid.compareTo(charge.getAmountDue()) >= 0) {
            charge.setStatus(ChargeStatus.PAID);
        } else {
            charge.setStatus(ChargeStatus.PARTIAL);
        }
        studentChargeRepository.save(charge);

        payment.setCharge(charge);
        payment.setAppliedToCharge(true);
        paymentRepository.save(payment);

        DashboardService dashboardService = dashboardServiceProvider.getIfAvailable();
        if (dashboardService != null && charge.getSchool() != null) {
            dashboardService.evictDashboardCache(charge.getSchool().getId());
        }

        log.info("Applied payment {} (ETB {}) to charge {}. Charge status now {}.",
                paymentId, payment.getAmount(), chargeId, charge.getStatus());

        return true;
    }

    public record DueDatesPreviewResponse(
            int affectedCount,
            LocalDate calculatedDueDate,
            List<ChargeDueDateItem> items
    ) {}

    public record ChargeDueDateItem(
            Long chargeId,
            Long studentId,
            String studentName,
            String feeTypeName,
            BigDecimal amountDue
    ) {}

    public DueDatesPreviewResponse previewSetDueDates(Long schoolId) {
        SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId)
                .orElseThrow(() -> new IllegalArgumentException("Payment settings not found"));

        if (!Boolean.TRUE.equals(settings.getDueDatesEnabled()) || settings.getDueDayOfMonth() == null) {
            throw new IllegalArgumentException("Due dates are not enabled for this school");
        }

        LocalDate today = com.schoolpay.fee.DueDateCalculator.getTodayInAddis();
        int month = today.getMonthValue();
        int year = today.getYear();

        LocalDate calculatedDueDate = com.schoolpay.fee.DueDateCalculator.calculateDueDate(year, month, settings.getDueDayOfMonth());

        List<StudentCharge> unpaidCharges = studentChargeRepository
                .findUnpaidChargesWithoutDueDate(schoolId, month, year);

        List<ChargeDueDateItem> items = unpaidCharges.stream()
                .map(c -> new ChargeDueDateItem(
                        c.getId(),
                        c.getStudent().getId(),
                        c.getStudent().getFullName(),
                        c.getFeeType() != null ? c.getFeeType().getName() : "Fee",
                        c.getAmountDue()
                ))
                .collect(Collectors.toList());

        return new DueDatesPreviewResponse(unpaidCharges.size(), calculatedDueDate, items);
    }

    @Transactional
    public int applySetDueDates(Long schoolId, int expectedCount) {
        SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId)
                .orElseThrow(() -> new IllegalArgumentException("Payment settings not found"));

        if (!Boolean.TRUE.equals(settings.getDueDatesEnabled()) || settings.getDueDayOfMonth() == null) {
            throw new IllegalArgumentException("Due dates are not enabled for this school");
        }

        LocalDate today = com.schoolpay.fee.DueDateCalculator.getTodayInAddis();
        int month = today.getMonthValue();
        int year = today.getYear();

        LocalDate calculatedDueDate = com.schoolpay.fee.DueDateCalculator.calculateDueDate(year, month, settings.getDueDayOfMonth());

        List<StudentCharge> unpaidCharges = studentChargeRepository
                .findUnpaidChargesWithoutDueDate(schoolId, month, year);

        if (unpaidCharges.size() != expectedCount) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.CONFLICT,
                    String.format("Conflict: expected %d charges to update but found %d. Preview again.",
                            expectedCount, unpaidCharges.size()));
        }

        for (StudentCharge charge : unpaidCharges) {
            charge.setDueDate(calculatedDueDate);
            studentChargeRepository.save(charge);
        }

        log.info("Applied due date {} to {} unpaid charges for school {}",
                calculatedDueDate, unpaidCharges.size(), schoolId);
        return unpaidCharges.size();
    }
}
