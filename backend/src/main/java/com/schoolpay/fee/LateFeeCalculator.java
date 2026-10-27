package com.schoolpay.fee;

import com.schoolpay.model.LateFeeType;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Pure, stateless late fee calculation engine.
 * Computes FLAT and PERCENT late fees, applied HALF_UP to 2 decimal places, and enforces optional caps.
 */
public final class LateFeeCalculator {

    private static final BigDecimal HUNDRED = new BigDecimal("100");

    private LateFeeCalculator() {
        // Utility class
    }

    public static BigDecimal calculateLateFee(
            BigDecimal baseAmount,
            BigDecimal discountAmount,
            LateFeeType type,
            BigDecimal flatAmount,
            BigDecimal percent,
            BigDecimal maxAmount) {

        if (type == null) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }

        BigDecimal safeBase = baseAmount != null ? baseAmount : BigDecimal.ZERO;
        BigDecimal safeDiscount = discountAmount != null ? discountAmount : BigDecimal.ZERO;
        BigDecimal subjectAmount = safeBase.subtract(safeDiscount).max(BigDecimal.ZERO);
        if (subjectAmount.compareTo(BigDecimal.ZERO) <= 0) {
            return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        }

        BigDecimal fee;
        if (type == LateFeeType.FLAT) {
            fee = flatAmount != null ? flatAmount : BigDecimal.ZERO;
        } else if (type == LateFeeType.PERCENT) {

            BigDecimal safePercent = percent != null ? percent : BigDecimal.ZERO;
            if (safePercent.compareTo(BigDecimal.ZERO) <= 0) {
                fee = BigDecimal.ZERO;
            } else {
                fee = subjectAmount.multiply(safePercent)
                        .divide(HUNDRED, 2, RoundingMode.HALF_UP);
            }
        } else {
            fee = BigDecimal.ZERO;
        }

        // Apply non-negative floor
        fee = fee.max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);

        // Apply max amount cap if specified
        if (maxAmount != null && maxAmount.compareTo(BigDecimal.ZERO) >= 0 && fee.compareTo(maxAmount) > 0) {
            fee = maxAmount.setScale(2, RoundingMode.HALF_UP);
        }

        return fee;
    }

    public static BigDecimal calculateLateFee(
            BigDecimal baseAmount,
            LateFeeType type,
            BigDecimal flatAmount,
            BigDecimal percent,
            BigDecimal maxAmount) {
        return calculateLateFee(baseAmount, BigDecimal.ZERO, type, flatAmount, percent, maxAmount);
    }

    public static boolean isCategoryEligible(String category, String allowedCategories) {
        if (allowedCategories == null || allowedCategories.isBlank()) {
            return true;
        }
        if (category == null || category.isBlank()) {
            return false;
        }
        for (String part : allowedCategories.split(",")) {
            if (part.trim().equalsIgnoreCase(category.trim())) {
                return true;
            }
        }
        return false;
    }
}
