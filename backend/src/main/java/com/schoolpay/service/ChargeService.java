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

    /**
     * Idempotently ensures a charge exists for student + feeType + month + year.
     * Takes an immutable snapshot of feeType.amount as base_amount.
     *
     * Inactive student, inactive fee type, or non-bus student for bus fee get no charge (returns null).
     * Enforces that schoolId matches both student and feeType.
     */
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.REQUIRES_NEW)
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

        // Check if there is already an existing PAID payment (e.g. from historical data or direct test seed)
        Optional<Payment> existingPaidPayment = paymentRepository
                .findFirstByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(studentId, feeTypeId, month, year, "PAID");

        BigDecimal snapshotAmount = feeType.getAmount() != null ? feeType.getAmount() : BigDecimal.ZERO;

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
                paymentRepository.save(p);
            }
            return charge;
        }

        // Idempotent atomic insert for UNPAID charge (ON CONFLICT DO NOTHING)
        String sql = "INSERT INTO student_charges (" +
                "school_id, student_id, fee_type_id, month, year, " +
                "base_amount, discount_amount, late_fee_amount, amount_due, amount_paid, " +
                "status, version, created_at, updated_at" +
                ") VALUES (?, ?, ?, ?, ?, ?, 0.00, 0.00, ?, 0.00, 'UNPAID', 0, NOW(), NOW()) " +
                "ON CONFLICT (student_id, fee_type_id, month, year) DO NOTHING";

        jdbcTemplate.update(sql, schoolId, studentId, feeTypeId, month, year, snapshotAmount, snapshotAmount);

        return studentChargeRepository
                .findBySchoolIdAndStudentIdAndFeeTypeIdAndMonthAndYear(schoolId, studentId, feeTypeId, month, year)
                .orElseThrow(() -> new IllegalStateException("Failed to load or insert charge for student " + studentId));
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
        return count;
    }

    /**
     * Scheduled job on 1st of each month at 03:00 Africa/Addis_Ababa.
     * Generates charges for all ACTIVE and TRIAL schools.
     */
    @Scheduled(cron = "0 0 3 1 * ?", zone = "Africa/Addis_Ababa")
    public void runMonthlyChargeGeneration() {
        Boolean lockAcquired = jdbcTemplate.queryForObject(
                "SELECT pg_try_advisory_lock(?)", Boolean.class, ADVISORY_LOCK_KEY);

        if (!Boolean.TRUE.equals(lockAcquired)) {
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

            for (School school : schools) {
                try {
                    TenantContext.setCurrentSchoolId(school.getId());
                    MDC.put("schoolId", String.valueOf(school.getId()));
                    generateChargesForMonth(school.getId(), month, year);
                } catch (Exception e) {
                    log.error("Failed to generate charges for school {}: {}", school.getId(), e.getMessage(), e);
                } finally {
                    TenantContext.clear();
                    MDC.remove("schoolId");
                }
            }
            log.info("Completed monthly charge generation job {}", jobRunId);
        } finally {
            try {
                jdbcTemplate.queryForObject("SELECT pg_advisory_unlock(?)", Boolean.class, ADVISORY_LOCK_KEY);
            } catch (Exception e) {
                log.warn("Failed to release advisory lock {}: {}", ADVISORY_LOCK_KEY, e.getMessage());
            }
            MDC.remove("jobRunId");
        }
    }

    /**
     * Applies a payment to a charge.
     * Must be called in the same transaction as payment state transition to PAID.
     * Acquires a pessimistic row lock on the charge.
     *
     * In 6A only full payments exist: if payment.amount != outstanding, routes to review queue and does NOT mark charge paid.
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

        // Idempotency: if charge is already PAID and this payment is linked
        if (ChargeStatus.PAID.equals(charge.getStatus())) {
            if (payment.getCharge() != null && payment.getCharge().getId().equals(charge.getId())) {
                log.info("Charge {} is already PAID for payment {}. Idempotent no-op.", chargeId, paymentId);
                return true;
            }
        }

        BigDecimal outstanding = charge.getAmountDue().subtract(charge.getAmountPaid());

        // Amount verification: in 6A, only full payments exist
        if (payment.getAmount() == null || payment.getAmount().compareTo(outstanding) != 0) {
            log.warn("Payment amount mismatch for charge {}: outstanding is ETB {} but payment is ETB {}. Routing to review queue.",
                    chargeId, outstanding, payment.getAmount());

            paymentReviewQueueRepository.save(PaymentReviewQueue.builder()
                    .payment(payment)
                    .txRef(payment.getTxRef())
                    .reason("AMOUNT_MISMATCH")
                    .details(String.format(Locale.US, "Charge amount due is ETB %.2f but payment amount is ETB %.2f",
                            outstanding, payment.getAmount() != null ? payment.getAmount() : BigDecimal.ZERO))
                    .status("OPEN")
                    .build());

            return false;
        }

        // Apply full payment
        charge.setAmountPaid(charge.getAmountPaid().add(payment.getAmount()));
        charge.setStatus(ChargeStatus.PAID);
        studentChargeRepository.save(charge);

        payment.setCharge(charge);
        paymentRepository.save(payment);

        DashboardService dashboardService = dashboardServiceProvider.getIfAvailable();
        if (dashboardService != null && charge.getSchool() != null) {
            dashboardService.evictDashboardCache(charge.getSchool().getId());
        }

        log.info("Applied payment {} (ETB {}) to charge {}. Charge status now PAID.",
                paymentId, payment.getAmount(), chargeId);

        return true;
    }
}
