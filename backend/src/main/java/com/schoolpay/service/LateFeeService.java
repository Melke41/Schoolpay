package com.schoolpay.service;

import com.schoolpay.annotation.CrossTenantAccess;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.fee.DueDateCalculator;
import com.schoolpay.fee.LateFeeCalculator;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.util.InputSanitizer;
import com.schoolpay.util.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
@CrossTenantAccess(reason = "Scheduled late fee job operates across multiple schools; administrative waives are school-scoped")
public class LateFeeService {

    private static final long LATE_FEE_ADVISORY_LOCK_KEY = 7429183743L;

    private final StudentChargeRepository studentChargeRepository;
    private final ChargeAdjustmentRepository chargeAdjustmentRepository;
    private final SchoolPaymentSettingsRepository schoolPaymentSettingsRepository;
    private final PaymentRepository paymentRepository;
    private final SchoolRepository schoolRepository;
    private final AdminRepository adminRepository;
    private final AuditLogService auditLogService;
    private final InputSanitizer inputSanitizer;
    private final AdvisoryLockService advisoryLockService;
    private final org.springframework.transaction.PlatformTransactionManager transactionManager;

    /**
     * Daily scheduled job at 01:00 Africa/Addis_Ababa.
     * Evaluates active and trial schools with late fees enabled.
     * Protected by dedicated-connection advisory lock with per-school transactions.
     */
    @Scheduled(cron = "0 0 1 * * *", zone = "Africa/Addis_Ababa")
    public void runDailyLateFeeJob() {
        boolean lockAcquired = advisoryLockService.tryLock(LATE_FEE_ADVISORY_LOCK_KEY);

        if (!lockAcquired) {
            log.info("Another instance is running the daily late fee job. Skipping.");
            return;
        }

        String jobRunId = UUID.randomUUID().toString();
        MDC.put("jobRunId", jobRunId);
        try {
            LocalDate today = DueDateCalculator.getTodayInAddis();
            log.info("Starting daily late fee job {} for date {}", jobRunId, today);

            List<School> schools = schoolRepository.findAll().stream()
                    .filter(s -> "ACTIVE".equalsIgnoreCase(s.getSubscriptionStatus()) || "TRIAL".equalsIgnoreCase(s.getSubscriptionStatus()))
                    .collect(Collectors.toList());

            org.springframework.transaction.support.TransactionTemplate txTemplate =
                    new org.springframework.transaction.support.TransactionTemplate(transactionManager);
            txTemplate.setPropagationBehavior(org.springframework.transaction.TransactionDefinition.PROPAGATION_REQUIRES_NEW);

            int totalApplied = 0;
            for (School school : schools) {
                try {
                    TenantContext.setCurrentSchoolId(school.getId());
                    MDC.put("schoolId", String.valueOf(school.getId()));
                    Integer applied = txTemplate.execute(status -> processLateFeesForSchool(school.getId(), today));
                    totalApplied += (applied != null ? applied : 0);
                } catch (Exception e) {
                    log.error("Failed to process late fees for school {}: {}", school.getId(), e.getMessage(), e);
                } finally {
                    TenantContext.clear();
                    MDC.remove("schoolId");
                }
            }

            log.info("Completed daily late fee job {}: applied late fees to {} charges", jobRunId, totalApplied);
        } finally {
            MDC.remove("jobRunId");
            advisoryLockService.unlock(LATE_FEE_ADVISORY_LOCK_KEY);
        }
    }

    public int processLateFeesForSchool(Long schoolId, LocalDate today) {
        SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId).orElse(null);
        if (settings == null || !Boolean.TRUE.equals(settings.getLateFeeEnabled()) || !Boolean.TRUE.equals(settings.getDueDatesEnabled())) {
            return 0;
        }

        Set<String> allowedCategories = Arrays.stream(settings.getLateFeeCategories().split(","))
                .map(String::trim)
                .map(String::toUpperCase)
                .collect(Collectors.toSet());

        List<StudentCharge> candidates = studentChargeRepository.findPotentiallyOverdueCharges(schoolId);
        int appliedCount = 0;

        for (StudentCharge candidate : candidates) {
            // 1. Eligibility check: dueDate + gracePeriod < today
            if (!DueDateCalculator.isPastDue(candidate.getDueDate(), settings.getGracePeriodDays(), today)) {
                continue;
            }

            // 2. Fee type category check
            if (candidate.getFeeType() != null && candidate.getFeeType().getType() != null) {
                if (!allowedCategories.contains(candidate.getFeeType().getType().toUpperCase())) {
                    continue;
                }
            }

            // 3. Skip if there is a PENDING payment
            if (paymentRepository.existsByChargeIdAndStatus(candidate.getId(), "PENDING")) {
                log.info("Skipping charge {} due to in-flight PENDING payment", candidate.getId());
                continue;
            }

            // 4. Skip if already fined or waived
            if (chargeAdjustmentRepository.existsByChargeIdAndTypeIn(
                    candidate.getId(), List.of(AdjustmentType.LATE_FEE, AdjustmentType.LATE_FEE_WAIVER))) {
                continue;
            }

            // 5. Apply under pessimistic lock
            boolean applied = applyLateFeeToCharge(candidate.getId(), settings);
            if (applied) {
                appliedCount++;
            }
        }

        return appliedCount;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean applyLateFeeToCharge(Long chargeId, SchoolPaymentSettings settings) {
        StudentCharge charge = studentChargeRepository.findByIdWithLock(chargeId).orElse(null);
        if (charge == null) {
            return false;
        }

        // Re-verify under lock: must not be PAID, WAIVED or CANCELLED
        if (ChargeStatus.PAID.equals(charge.getStatus())
                || ChargeStatus.WAIVED.equals(charge.getStatus())
                || ChargeStatus.CANCELLED.equals(charge.getStatus())) {
            return false;
        }

        // Re-verify no in-flight pending payment
        if (paymentRepository.existsByChargeIdAndStatus(charge.getId(), "PENDING")) {
            return false;
        }

        // Re-verify no existing late fee adjustment
        if (chargeAdjustmentRepository.existsByChargeIdAndTypeIn(
                charge.getId(), List.of(AdjustmentType.LATE_FEE, AdjustmentType.LATE_FEE_WAIVER))) {
            return false;
        }

        BigDecimal fee = LateFeeCalculator.calculateLateFee(
                charge.getBaseAmount(),
                charge.getDiscountAmount(),
                settings.getLateFeeType(),
                settings.getLateFeeFlatAmount(),
                settings.getLateFeePercent(),
                settings.getLateFeeMaxAmount()
        );

        if (fee.compareTo(BigDecimal.ZERO) <= 0) {
            return false;
        }

        // 1. Create append-only adjustment
        ChargeAdjustment adjustment = ChargeAdjustment.builder()
                .school(charge.getSchool())
                .charge(charge)
                .type(AdjustmentType.LATE_FEE)
                .amount(fee)
                .source(AdjustmentSource.LATE_FEE_JOB)
                .reasonCode("OVERDUE_PENALTY")
                .note("Automated late fee applied after grace period")
                .build();
        chargeAdjustmentRepository.save(adjustment);

        // 2. Update charge ledger
        charge.setLateFeeAmount(charge.getLateFeeAmount().add(fee));
        charge.setAmountDue(charge.getBaseAmount().subtract(charge.getDiscountAmount()).add(charge.getLateFeeAmount()));
        studentChargeRepository.save(charge);

        log.info("Applied late fee of ETB {} to charge ID {} (student ID {})",
                fee, charge.getId(), charge.getStudent().getId());
        return true;
    }

    @Transactional
    public StudentCharge waiveLateFee(Long chargeId, Long schoolId, Long adminId, String reason) {
        if (reason == null || reason.trim().isEmpty()) {
            throw new IllegalArgumentException("Waiver reason is required");
        }
        String sanitizedReason = inputSanitizer != null ? inputSanitizer.sanitizeText(reason) : reason.trim();
        if (sanitizedReason.length() > 200) {
            sanitizedReason = sanitizedReason.substring(0, 200);
        }

        StudentCharge charge = studentChargeRepository.findByIdAndSchoolIdWithLock(chargeId, schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("Charge not found: " + chargeId));

        if (charge.getLateFeeAmount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalStateException("Charge has no late fee to waive");
        }

        BigDecimal waivedAmount = charge.getLateFeeAmount();
        Admin admin = adminId != null ? adminRepository.findById(adminId).orElse(null) : null;

        // Write append-only LATE_FEE_WAIVER adjustment
        ChargeAdjustment adjustment = ChargeAdjustment.builder()
                .school(charge.getSchool())
                .charge(charge)
                .type(AdjustmentType.LATE_FEE_WAIVER)
                .amount(waivedAmount)
                .source(AdjustmentSource.ADMIN_WAIVE)
                .reasonCode("LATE_FEE_WAIVED")
                .note(sanitizedReason)
                .actorAdmin(admin)
                .build();
        chargeAdjustmentRepository.save(adjustment);

        // Update charge ledger
        charge.setLateFeeAmount(BigDecimal.ZERO);
        charge.setAmountDue(charge.getBaseAmount().subtract(charge.getDiscountAmount()));

        BigDecimal outstanding = charge.getAmountDue().subtract(charge.getAmountPaid());
        if (outstanding.compareTo(BigDecimal.ZERO) <= 0) {
            charge.setStatus(ChargeStatus.PAID);
        }
        StudentCharge savedCharge = studentChargeRepository.save(charge);

        if (auditLogService != null) {
            String adminPhone = admin != null ? admin.getPhone() : null;
            auditLogService.log(
                    adminPhone, "SCHOOL_ADMIN", adminId, schoolId,
                    "WAIVE_LATE_FEE", "STUDENT_CHARGE", chargeId,
                    Map.of("lateFeeAmount", waivedAmount),
                    Map.of("lateFeeAmount", BigDecimal.ZERO, "reason", sanitizedReason),
                    null, "Waived late fee of ETB " + waivedAmount + ": " + sanitizedReason, true, null
            );
        }

        log.info("Waived late fee of ETB {} for charge ID {} by admin ID {}", waivedAmount, chargeId, adminId);
        return savedCharge;
    }
}
