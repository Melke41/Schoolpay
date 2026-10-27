package com.schoolpay.fee;

import com.schoolpay.model.PlatformFeeMode;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Pure, stateless platform transaction fee calculation engine.
 * Computes fee = flat + (principal * percent / 100), HALF_UP, clamped to [min, max].
 * Distinguishes ADDED_TO_PARENT (parent pays gross) from DEDUCTED_FROM_SCHOOL (parent pays principal).
 * Cash payments and NONE mode always evaluate to ZERO fee.
 */
public final class PlatformFeeCalculator {

    private static final BigDecimal HUNDRED = new BigDecimal("100");

    public record PlatformFeeResult(
            BigDecimal principal,
            BigDecimal feeAmount,
            BigDecimal grossAmount,
            BigDecimal schoolNetAmount,
            PlatformFeeMode mode
    ) {}

    private PlatformFeeCalculator() {
        // Utility class
    }

    public static PlatformFeeResult calculate(
            BigDecimal principal,
            PlatformFeeMode mode,
            BigDecimal percent,
            BigDecimal flatAmount,
            BigDecimal minAmount,
            BigDecimal maxAmount,
            String paymentMethod) {

        BigDecimal safePrincipal = principal != null ? principal.setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

        if (mode == null || mode == PlatformFeeMode.NONE
                || "CASH".equalsIgnoreCase(paymentMethod)
                || safePrincipal.compareTo(BigDecimal.ZERO) <= 0) {
            return new PlatformFeeResult(
                    safePrincipal,
                    BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                    safePrincipal,
                    safePrincipal,
                    mode != null ? mode : PlatformFeeMode.NONE
            );
        }

        BigDecimal safeFlat = flatAmount != null ? flatAmount : BigDecimal.ZERO;
        BigDecimal safePercent = percent != null ? percent : BigDecimal.ZERO;

        BigDecimal percentPart = safePrincipal.multiply(safePercent)
                .divide(HUNDRED, 2, RoundingMode.HALF_UP);
        BigDecimal rawFee = safeFlat.add(percentPart).setScale(2, RoundingMode.HALF_UP);

        // Clamp to minAmount
        if (minAmount != null && minAmount.compareTo(BigDecimal.ZERO) >= 0 && rawFee.compareTo(minAmount) < 0) {
            rawFee = minAmount.setScale(2, RoundingMode.HALF_UP);
        }

        // Clamp to maxAmount
        if (maxAmount != null && maxAmount.compareTo(BigDecimal.ZERO) >= 0 && rawFee.compareTo(maxAmount) > 0) {
            rawFee = maxAmount.setScale(2, RoundingMode.HALF_UP);
        }

        BigDecimal fee = rawFee.max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);

        BigDecimal grossAmount;
        BigDecimal schoolNetAmount;

        if (mode == PlatformFeeMode.ADDED_TO_PARENT) {
            grossAmount = safePrincipal.add(fee).setScale(2, RoundingMode.HALF_UP);
            schoolNetAmount = safePrincipal;
        } else { // DEDUCTED_FROM_SCHOOL
            grossAmount = safePrincipal;
            schoolNetAmount = safePrincipal.subtract(fee).setScale(2, RoundingMode.HALF_UP);
        }

        return new PlatformFeeResult(
                safePrincipal,
                fee,
                grossAmount,
                schoolNetAmount,
                mode
        );
    }

    public static PlatformFeeResult calculate(
            BigDecimal principal,
            PlatformFeeMode mode,
            BigDecimal percent,
            BigDecimal flatAmount,
            BigDecimal minAmount,
            BigDecimal maxAmount) {
        return calculate(principal, mode, percent, flatAmount, minAmount, maxAmount, "TELEBIRR");
    }
}
