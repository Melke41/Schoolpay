package com.schoolpay.service;

import com.schoolpay.dto.PlatformFeeSummaryDto;
import com.schoolpay.dto.SchoolFeeSettingsDto;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.*;
import com.schoolpay.repository.PlatformFeeLedgerRepository;
import com.schoolpay.repository.SchoolFeeSettingsRepository;
import com.schoolpay.repository.SchoolRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class PlatformFeeLedgerService {

    private final PlatformFeeLedgerRepository platformFeeLedgerRepository;
    private final SchoolFeeSettingsRepository schoolFeeSettingsRepository;
    private final SchoolRepository schoolRepository;
    private final AuditLogService auditLogService;

    @Transactional
    public void recordAccruedFee(Payment payment) {
        if (payment == null || payment.getId() == null) {
            return;
        }

        BigDecimal feeAmount = payment.getPlatformFeeAmount();
        if (feeAmount == null || feeAmount.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }

        // Idempotent check: if a ledger row already exists for this payment_id, do nothing
        if (platformFeeLedgerRepository.existsByPaymentId(payment.getId())) {
            log.info("Platform fee ledger entry already exists for payment ID {}. Idempotent no-op.", payment.getId());
            return;
        }

        PlatformFeeMode mode = PlatformFeeMode.NONE;
        if (payment.getFeeModeSnapshot() != null) {
            try {
                mode = PlatformFeeMode.valueOf(payment.getFeeModeSnapshot());
            } catch (IllegalArgumentException e) {
                log.warn("Invalid feeModeSnapshot '{}' on payment ID {}. Defaulting to NONE.",
                        payment.getFeeModeSnapshot(), payment.getId());
            }
        }

        PlatformFeeLedger ledgerEntry = PlatformFeeLedger.builder()
                .school(payment.getSchool())
                .payment(payment)
                .feeAmount(feeAmount)
                .mode(mode)
                .status(PlatformFeeStatus.ACCRUED)
                .createdAt(LocalDateTime.now())
                .build();

        platformFeeLedgerRepository.save(ledgerEntry);
        log.info("Accrued platform fee of ETB {} recorded for payment ID {} (mode: {})",
                feeAmount, payment.getId(), mode);
    }

    @Transactional
    public void voidFee(Payment payment) {
        if (payment == null || payment.getId() == null) {
            return;
        }

        platformFeeLedgerRepository.findByPaymentId(payment.getId()).ifPresent(ledger -> {
            if (ledger.getStatus() == PlatformFeeStatus.ACCRUED) {
                ledger.setStatus(PlatformFeeStatus.VOIDED);
                ledger.setVoidedAt(LocalDateTime.now());
                platformFeeLedgerRepository.save(ledger);
                log.info("Platform fee entry for payment ID {} marked VOIDED", payment.getId());
            }
        });
    }

    @Transactional(readOnly = true)
    public SchoolFeeSettingsDto getSchoolFeeSettings(Long schoolId) {
        return schoolFeeSettingsRepository.findBySchoolId(schoolId)
                .map(s -> SchoolFeeSettingsDto.builder()
                        .feeMode(s.getPlatformFeeMode())
                        .feePercent(s.getFeePercent())
                        .feeFlat(s.getFeeFlatAmount())
                        .minFee(s.getFeeMinAmount())
                        .maxFee(s.getFeeMaxAmount())
                        .updatedAt(s.getUpdatedAt())
                        .build())
                .orElse(SchoolFeeSettingsDto.builder()
                        .feeMode(PlatformFeeMode.NONE)
                        .feePercent(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP))
                        .feeFlat(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP))
                        .minFee(null)
                        .maxFee(null)
                        .updatedAt(null)
                        .build());
    }

    @Transactional
    public SchoolFeeSettingsDto updateSchoolFeeSettings(Long schoolId, Long superAdminId, String superAdminPhone, SchoolFeeSettingsDto dto) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found: " + schoolId));

        SchoolFeeSettings settings = schoolFeeSettingsRepository.findBySchoolId(schoolId)
                .orElseGet(() -> SchoolFeeSettings.builder()
                        .school(school)
                        .platformFeeMode(PlatformFeeMode.NONE)
                        .feePercent(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP))
                        .feeFlatAmount(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP))
                        .build());

        Map<String, Object> beforeState = new LinkedHashMap<>();
        beforeState.put("platformFeeMode", settings.getPlatformFeeMode());
        beforeState.put("feePercent", settings.getFeePercent());
        beforeState.put("feeFlatAmount", settings.getFeeFlatAmount());
        beforeState.put("feeMinAmount", settings.getFeeMinAmount());
        beforeState.put("feeMaxAmount", settings.getFeeMaxAmount());

        settings.setPlatformFeeMode(dto.getFeeMode() != null ? dto.getFeeMode() : PlatformFeeMode.NONE);
        settings.setFeePercent(dto.getFeePercent() != null ? dto.getFeePercent().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        settings.setFeeFlatAmount(dto.getFeeFlat() != null ? dto.getFeeFlat().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        settings.setFeeMinAmount(dto.getMinFee() != null ? dto.getMinFee().setScale(2, RoundingMode.HALF_UP) : null);
        settings.setFeeMaxAmount(dto.getMaxFee() != null ? dto.getMaxFee().setScale(2, RoundingMode.HALF_UP) : null);
        settings.setUpdatedAt(LocalDateTime.now());

        SchoolFeeSettings saved = schoolFeeSettingsRepository.save(settings);

        Map<String, Object> afterState = new LinkedHashMap<>();
        afterState.put("platformFeeMode", saved.getPlatformFeeMode());
        afterState.put("feePercent", saved.getFeePercent());
        afterState.put("feeFlatAmount", saved.getFeeFlatAmount());
        afterState.put("feeMinAmount", saved.getFeeMinAmount());
        afterState.put("feeMaxAmount", saved.getFeeMaxAmount());

        if (auditLogService != null) {
            auditLogService.log(
                    superAdminPhone, "SUPER_ADMIN", superAdminId, schoolId,
                    "UPDATE_SCHOOL_FEE_SETTINGS", "SCHOOL_FEE_SETTINGS", saved.getId(),
                    beforeState, afterState, null, "Updated school fee settings", true, null
            );
        }

        return SchoolFeeSettingsDto.builder()
                .feeMode(saved.getPlatformFeeMode())
                .feePercent(saved.getFeePercent())
                .feeFlat(saved.getFeeFlatAmount())
                .minFee(saved.getFeeMinAmount())
                .maxFee(saved.getFeeMaxAmount())
                .updatedAt(saved.getUpdatedAt())
                .build();
    }

    @Transactional(readOnly = true)
    public List<PlatformFeeSummaryDto> getMonthlySummary(Integer month, Integer year) {
        int targetMonth = month != null ? month : com.schoolpay.fee.DueDateCalculator.getTodayInAddis().getMonthValue();
        int targetYear = year != null ? year : com.schoolpay.fee.DueDateCalculator.getTodayInAddis().getYear();

        return platformFeeLedgerRepository.findMonthlySummary(PlatformFeeStatus.ACCRUED, targetYear, targetMonth)
                .stream()
                .map(p -> PlatformFeeSummaryDto.builder()
                        .schoolId(p.getSchoolId())
                        .schoolName(p.getSchoolName())
                        .feeMode(p.getMode())
                        .totalFee(p.getTotalFee() != null ? p.getTotalFee().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP))
                        .transactionCount(p.getTransactionCount() != null ? p.getTransactionCount() : 0L)
                        .build())
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<PlatformFeeLedger> getSchoolMonthlyLedger(Long schoolId, Integer month, Integer year) {
        int targetMonth = month != null ? month : com.schoolpay.fee.DueDateCalculator.getTodayInAddis().getMonthValue();
        int targetYear = year != null ? year : com.schoolpay.fee.DueDateCalculator.getTodayInAddis().getYear();

        return platformFeeLedgerRepository.findBySchoolIdAndMonthAndYear(schoolId, targetYear, targetMonth);
    }

    @Transactional(readOnly = true)
    public BigDecimal getTotalAccruedRevenue() {
        BigDecimal total = platformFeeLedgerRepository.getTotalFeeRevenueByStatus(PlatformFeeStatus.ACCRUED);
        return total != null ? total.setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
    }
}
