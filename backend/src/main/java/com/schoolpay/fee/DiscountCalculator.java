package com.schoolpay.fee;

import com.schoolpay.model.AdjustmentType;
import com.schoolpay.model.DiscountType;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public final class DiscountCalculator {

    private DiscountCalculator() {
    }

    /**
     * Pure, stateless discount calculator.
     *
     * @param baseAmount    the raw charge base amount
     * @param candidates    list of candidate discounts
     * @param allowStacking true if discounts can be summed; false if only the single largest applies
     * @return DiscountCalculationResult containing discount total, amount due, and adjustment breakdown
     */
    public static DiscountCalculationResult calculate(
            BigDecimal baseAmount,
            List<DiscountCandidate> candidates,
            boolean allowStacking
    ) {
        if (baseAmount == null || baseAmount.compareTo(BigDecimal.ZERO) <= 0) {
            BigDecimal zero = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            return DiscountCalculationResult.builder()
                    .baseAmount(zero)
                    .discountTotal(zero)
                    .amountDue(zero)
                    .adjustments(Collections.emptyList())
                    .build();
        }

        BigDecimal normalizedBase = baseAmount.setScale(2, RoundingMode.HALF_UP);

        if (candidates == null || candidates.isEmpty()) {
            return DiscountCalculationResult.builder()
                    .baseAmount(normalizedBase)
                    .discountTotal(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP))
                    .amountDue(normalizedBase)
                    .adjustments(Collections.emptyList())
                    .build();
        }

        // Evaluate raw discount for each candidate
        class EvaluatedCandidate {
            final DiscountCandidate candidate;
            final BigDecimal rawDiscount;

            EvaluatedCandidate(DiscountCandidate candidate, BigDecimal rawDiscount) {
                this.candidate = candidate;
                this.rawDiscount = rawDiscount;
            }
        }

        List<EvaluatedCandidate> evaluated = new ArrayList<>();
        for (DiscountCandidate candidate : candidates) {
            if (candidate.getValue() == null || candidate.getValue().compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }
            BigDecimal raw;
            if (candidate.getDiscountType() == DiscountType.PERCENT) {
                raw = candidate.getValue()
                        .multiply(normalizedBase)
                        .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
            } else {
                raw = candidate.getValue().setScale(2, RoundingMode.HALF_UP);
            }

            if (raw.compareTo(normalizedBase) > 0) {
                raw = normalizedBase;
            }
            if (raw.compareTo(BigDecimal.ZERO) > 0) {
                evaluated.add(new EvaluatedCandidate(candidate, raw));
            }
        }

        if (evaluated.isEmpty()) {
            return DiscountCalculationResult.builder()
                    .baseAmount(normalizedBase)
                    .discountTotal(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP))
                    .amountDue(normalizedBase)
                    .adjustments(Collections.emptyList())
                    .build();
        }

        List<AdjustmentItem> adjustments = new ArrayList<>();
        BigDecimal totalDiscount;

        if (!allowStacking) {
            // Find single largest discount
            EvaluatedCandidate best = evaluated.get(0);
            for (int i = 1; i < evaluated.size(); i++) {
                if (evaluated.get(i).rawDiscount.compareTo(best.rawDiscount) > 0) {
                    best = evaluated.get(i);
                }
            }
            totalDiscount = best.rawDiscount;
            adjustments.add(AdjustmentItem.builder()
                    .type(AdjustmentType.DISCOUNT)
                    .amount(totalDiscount)
                    .source(best.candidate.getSource())
                    .reasonCode(best.candidate.getReasonCode())
                    .note(best.candidate.getNote())
                    .studentDiscountId(best.candidate.getStudentDiscountId())
                    .build());
        } else {
            // Stack discounts, capped at normalizedBase
            BigDecimal currentSum = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            for (EvaluatedCandidate item : evaluated) {
                BigDecimal remaining = normalizedBase.subtract(currentSum);
                if (remaining.compareTo(BigDecimal.ZERO) <= 0) {
                    break;
                }
                BigDecimal toApply = item.rawDiscount.min(remaining);
                if (toApply.compareTo(BigDecimal.ZERO) > 0) {
                    currentSum = currentSum.add(toApply);
                    adjustments.add(AdjustmentItem.builder()
                            .type(AdjustmentType.DISCOUNT)
                            .amount(toApply)
                            .source(item.candidate.getSource())
                            .reasonCode(item.candidate.getReasonCode())
                            .note(item.candidate.getNote())
                            .studentDiscountId(item.candidate.getStudentDiscountId())
                            .build());
                }
            }
            totalDiscount = currentSum;
        }

        BigDecimal amountDue = normalizedBase.subtract(totalDiscount).setScale(2, RoundingMode.HALF_UP);

        return DiscountCalculationResult.builder()
                .baseAmount(normalizedBase)
                .discountTotal(totalDiscount)
                .amountDue(amountDue)
                .adjustments(adjustments)
                .build();
    }
}
