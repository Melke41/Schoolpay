package com.schoolpay.service;

import com.schoolpay.config.PaymentConfig;
import com.schoolpay.fee.DueDateCalculator;
import com.schoolpay.fee.PlatformFeeCalculator;
import com.schoolpay.model.ChargeStatus;
import com.schoolpay.model.PlatformFeeMode;
import com.schoolpay.model.SchoolFeeSettings;
import com.schoolpay.model.SchoolPaymentSettings;
import com.schoolpay.model.StudentCharge;
import com.schoolpay.repository.SchoolFeeSettingsRepository;
import com.schoolpay.repository.SchoolPaymentSettingsRepository;
import lombok.Builder;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;

@Component
@RequiredArgsConstructor
public class PaymentAmountResolver {

    private static final BigDecimal DEFAULT_CHAPA_FEE_PERCENT = new BigDecimal("2.50");

    private final SchoolPaymentSettingsRepository schoolPaymentSettingsRepository;
    private final SchoolFeeSettingsRepository schoolFeeSettingsRepository;

    @Autowired(required = false)
    private PaymentConfig paymentConfig;

    @Getter
    @Builder
    public static class PaymentAmountQuote {
        private final BigDecimal principalAmount;
        private final BigDecimal earlyDiscountAmount;
        private final BigDecimal platformFeeAmount;
        private final BigDecimal grossAmount;
        private final String feeModeSnapshot;
        private final BigDecimal feePercentSnapshot;
        private final BigDecimal feeFlatSnapshot;
    }

    public BigDecimal resolveAndValidateAmount(StudentCharge charge, BigDecimal clientAmount, Long schoolId) {
        PaymentAmountQuote quote = resolveQuote(charge, clientAmount, schoolId, "CASH", DueDateCalculator.getTodayInAddis());
        return quote.getPrincipalAmount();
    }

    public PaymentAmountQuote resolveQuote(StudentCharge charge, BigDecimal clientAmount, Long schoolId, String paymentMethod, LocalDate paymentDate) {
        if (charge == null) {
            throw new IllegalArgumentException("Charge cannot be null");
        }

        BigDecimal outstanding = charge.getAmountDue().subtract(charge.getAmountPaid()).setScale(2, RoundingMode.HALF_UP);

        if (outstanding.compareTo(BigDecimal.ZERO) <= 0
                || ChargeStatus.PAID.equals(charge.getStatus())
                || ChargeStatus.WAIVED.equals(charge.getStatus())
                || ChargeStatus.CANCELLED.equals(charge.getStatus())) {
            throw new RuntimeException("Fee already paid or settled for this month");
        }

        SchoolPaymentSettings settings = (schoolPaymentSettingsRepository != null && schoolId != null)
                ? schoolPaymentSettingsRepository.findBySchoolId(schoolId).orElse(null)
                : null;

        LocalDate effectivePaymentDate = paymentDate != null ? paymentDate : DueDateCalculator.getTodayInAddis();

        // 1. Evaluate early discount eligibility
        boolean earlyDiscountEligible = false;
        BigDecimal calculatedEarlyDiscount = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

        if (settings != null && Boolean.TRUE.equals(settings.getEarlyDiscountEnabled())
                && charge.getDueDate() != null
                && settings.getEarlyDiscountPercent() != null
                && settings.getEarlyDiscountPercent().compareTo(BigDecimal.ZERO) > 0
                && settings.getEarlyDiscountDaysBeforeDue() != null) {

            boolean onOrBeforeDeadline = DueDateCalculator.isEarlyDiscountEligible(
                    charge.getDueDate(), settings.getEarlyDiscountDaysBeforeDue(), effectivePaymentDate);

            if (onOrBeforeDeadline) {
                // Calculate potential early discount on the current outstanding PRINCIPAL (excluding late fee)
                BigDecimal safeBase = charge.getBaseAmount() != null ? charge.getBaseAmount() : BigDecimal.ZERO;
                BigDecimal safeDiscount = charge.getDiscountAmount() != null ? charge.getDiscountAmount() : BigDecimal.ZERO;
                BigDecimal principalBeforePayments = safeBase.subtract(safeDiscount).max(BigDecimal.ZERO);
                BigDecimal outstandingPrincipal = principalBeforePayments.subtract(charge.getAmountPaid()).max(BigDecimal.ZERO);

                BigDecimal potentialDiscount = outstandingPrincipal.multiply(settings.getEarlyDiscountPercent())
                        .divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);

                // Cap so total discount <= base_amount
                BigDecimal maxAdditionalDiscount = safeBase.subtract(safeDiscount).max(BigDecimal.ZERO);
                if (potentialDiscount.compareTo(maxAdditionalDiscount) > 0) {
                    potentialDiscount = maxAdditionalDiscount;
                }

                // Early discount applies only to payments clearing the full outstanding balance
                BigDecimal fullBalanceAfterDiscount = outstanding.subtract(potentialDiscount).setScale(2, RoundingMode.HALF_UP);

                boolean isFullPayment = (clientAmount == null)
                        || (clientAmount.setScale(2, RoundingMode.HALF_UP).compareTo(outstanding) == 0)
                        || (clientAmount.setScale(2, RoundingMode.HALF_UP).compareTo(fullBalanceAfterDiscount) == 0);

                if (isFullPayment && potentialDiscount.compareTo(BigDecimal.ZERO) > 0) {
                    earlyDiscountEligible = true;
                    calculatedEarlyDiscount = potentialDiscount;
                }
            }
        }

        BigDecimal principalAmount;
        if (earlyDiscountEligible) {
            principalAmount = outstanding.subtract(calculatedEarlyDiscount).setScale(2, RoundingMode.HALF_UP);
        } else {
            boolean allowPartial = settings != null && Boolean.TRUE.equals(settings.getAllowPartialPayments());

            if (clientAmount == null) {
                principalAmount = outstanding;
            } else {
                BigDecimal requested = clientAmount.setScale(2, RoundingMode.HALF_UP);
                if (!allowPartial) {
                    if (requested.compareTo(outstanding) != 0) {
                        throw new IllegalArgumentException("Partial payments are not enabled for this school");
                    }
                    principalAmount = outstanding;
                } else {
                    if (requested.compareTo(BigDecimal.ZERO) <= 0) {
                        throw new IllegalArgumentException("Payment amount must be greater than zero");
                    }
                    if (settings != null && settings.getMinPartialAmount() != null && requested.compareTo(settings.getMinPartialAmount()) < 0) {
                        throw new IllegalArgumentException("Payment amount must be at least ETB " + settings.getMinPartialAmount());
                    }
                    if (requested.compareTo(outstanding) > 0) {
                        throw new IllegalArgumentException("Payment amount cannot exceed outstanding balance of ETB " + outstanding);
                    }
                    principalAmount = requested;
                }
            }
        }

        // 2. Evaluate Platform Fee
        SchoolFeeSettings feeSettings = (schoolFeeSettingsRepository != null && schoolId != null)
                ? schoolFeeSettingsRepository.findBySchoolId(schoolId).orElse(null)
                : null;

        PlatformFeeCalculator.PlatformFeeResult feeResult;
        BigDecimal effectiveFeePercent = BigDecimal.ZERO;
        BigDecimal effectiveFeeFlat = BigDecimal.ZERO;

        if ("CHAPA".equalsIgnoreCase(paymentMethod)) {
            // Stakeholder Decision (a): Parent bears Chapa commission (ADDED_TO_PARENT) so school receives 100% tuition.
            boolean hasSchoolParentPassThrough = feeSettings != null
                    && feeSettings.getPlatformFeeMode() == PlatformFeeMode.ADDED_TO_PARENT
                    && ((feeSettings.getFeePercent() != null && feeSettings.getFeePercent().compareTo(BigDecimal.ZERO) > 0)
                        || (feeSettings.getFeeFlatAmount() != null && feeSettings.getFeeFlatAmount().compareTo(BigDecimal.ZERO) > 0));

            BigDecimal minFee;
            BigDecimal maxFee;
            if (hasSchoolParentPassThrough) {
                effectiveFeePercent = feeSettings.getFeePercent() != null ? feeSettings.getFeePercent() : BigDecimal.ZERO;
                effectiveFeeFlat = feeSettings.getFeeFlatAmount() != null ? feeSettings.getFeeFlatAmount() : BigDecimal.ZERO;
                minFee = feeSettings.getFeeMinAmount();
                maxFee = feeSettings.getFeeMaxAmount();
            } else {
                effectiveFeePercent = (paymentConfig != null && paymentConfig.getChapaDefaultFeePercent() != null)
                        ? paymentConfig.getChapaDefaultFeePercent()
                        : DEFAULT_CHAPA_FEE_PERCENT;
                effectiveFeeFlat = (paymentConfig != null && paymentConfig.getChapaDefaultFeeFlat() != null)
                        ? paymentConfig.getChapaDefaultFeeFlat()
                        : BigDecimal.ZERO;
                minFee = paymentConfig != null ? paymentConfig.getChapaDefaultFeeMin() : BigDecimal.ZERO;
                maxFee = paymentConfig != null ? paymentConfig.getChapaDefaultFeeMax() : null;
            }

            feeResult = PlatformFeeCalculator.calculate(
                    principalAmount,
                    PlatformFeeMode.ADDED_TO_PARENT,
                    effectiveFeePercent,
                    effectiveFeeFlat,
                    minFee,
                    maxFee,
                    paymentMethod
            );
        } else if (feeSettings != null) {
            effectiveFeePercent = feeSettings.getFeePercent() != null ? feeSettings.getFeePercent() : BigDecimal.ZERO;
            effectiveFeeFlat = feeSettings.getFeeFlatAmount() != null ? feeSettings.getFeeFlatAmount() : BigDecimal.ZERO;
            feeResult = PlatformFeeCalculator.calculate(
                    principalAmount,
                    feeSettings.getPlatformFeeMode(),
                    feeSettings.getFeePercent(),
                    feeSettings.getFeeFlatAmount(),
                    feeSettings.getFeeMinAmount(),
                    feeSettings.getFeeMaxAmount(),
                    paymentMethod
            );
        } else {
            feeResult = PlatformFeeCalculator.calculate(
                    principalAmount,
                    null,
                    BigDecimal.ZERO,
                    BigDecimal.ZERO,
                    null,
                    null,
                    paymentMethod
            );
        }

        return PaymentAmountQuote.builder()
                .principalAmount(principalAmount)
                .earlyDiscountAmount(calculatedEarlyDiscount)
                .platformFeeAmount(feeResult.feeAmount())
                .grossAmount(feeResult.grossAmount())
                .feeModeSnapshot(feeResult.mode() != null ? feeResult.mode().name() : "NONE")
                .feePercentSnapshot(effectiveFeePercent)
                .feeFlatSnapshot(effectiveFeeFlat)
                .build();
    }
}
