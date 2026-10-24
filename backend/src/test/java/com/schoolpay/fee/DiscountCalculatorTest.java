package com.schoolpay.fee;

import com.schoolpay.model.AdjustmentSource;
import com.schoolpay.model.AdjustmentType;
import com.schoolpay.model.DiscountType;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Collections;
import java.util.List;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.*;

class DiscountCalculatorTest {

    @Test
    @DisplayName("Empty or zero base returns zero amounts")
    void testZeroOrNegativeBase() {
        DiscountCalculationResult result1 = DiscountCalculator.calculate(BigDecimal.ZERO, Collections.emptyList(), false);
        assertEquals(new BigDecimal("0.00"), result1.getBaseAmount());
        assertEquals(new BigDecimal("0.00"), result1.getDiscountTotal());
        assertEquals(new BigDecimal("0.00"), result1.getAmountDue());
        assertTrue(result1.getAdjustments().isEmpty());

        DiscountCalculationResult result2 = DiscountCalculator.calculate(new BigDecimal("-50.00"), Collections.emptyList(), true);
        assertEquals(new BigDecimal("0.00"), result2.getBaseAmount());
        assertEquals(new BigDecimal("0.00"), result2.getDiscountTotal());
        assertEquals(new BigDecimal("0.00"), result2.getAmountDue());
    }

    @Test
    @DisplayName("No discounts returns base amount due")
    void testNoDiscounts() {
        DiscountCalculationResult result = DiscountCalculator.calculate(new BigDecimal("1200.00"), Collections.emptyList(), false);
        assertEquals(new BigDecimal("1200.00"), result.getBaseAmount());
        assertEquals(new BigDecimal("0.00"), result.getDiscountTotal());
        assertEquals(new BigDecimal("1200.00"), result.getAmountDue());
        assertTrue(result.getAdjustments().isEmpty());
    }

    @ParameterizedTest
    @CsvSource({
            "1000.00, 10, 100.00, 900.00",
            "1250.00, 15, 187.50, 1062.50",
            "333.33, 10, 33.33, 300.00",
            "100.00, 33.333, 33.33, 66.67",
            "100.00, 100, 100.00, 0.00"
    })
    @DisplayName("Single percent discount calculates correctly with HALF_UP")
    void testSinglePercentDiscount(String baseStr, String percentStr, String expectedDiscountStr, String expectedDueStr) {
        DiscountCandidate candidate = DiscountCandidate.builder()
                .source(AdjustmentSource.STUDENT_DISCOUNT)
                .discountType(DiscountType.PERCENT)
                .value(new BigDecimal(percentStr))
                .build();

        DiscountCalculationResult result = DiscountCalculator.calculate(new BigDecimal(baseStr), List.of(candidate), false);
        assertEquals(new BigDecimal(expectedDiscountStr), result.getDiscountTotal());
        assertEquals(new BigDecimal(expectedDueStr), result.getAmountDue());
        assertEquals(1, result.getAdjustments().size());
        assertEquals(new BigDecimal(expectedDiscountStr), result.getAdjustments().get(0).getAmount());
    }

    @Test
    @DisplayName("Non-stacking picks the single largest discount")
    void testNonStackingPicksLargest() {
        DiscountCandidate percent10 = DiscountCandidate.builder()
                .source(AdjustmentSource.STUDENT_DISCOUNT)
                .discountType(DiscountType.PERCENT)
                .value(new BigDecimal("10")) // 100 on 1000
                .reasonCode("SCHOLARSHIP")
                .build();

        DiscountCandidate fixed250 = DiscountCandidate.builder()
                .source(AdjustmentSource.ADMIN_MANUAL)
                .discountType(DiscountType.FIXED)
                .value(new BigDecimal("250.00")) // 250 on 1000
                .reasonCode("HARDSHIP")
                .build();

        DiscountCandidate percent15 = DiscountCandidate.builder()
                .source(AdjustmentSource.SIBLING_RULE)
                .discountType(DiscountType.PERCENT)
                .value(new BigDecimal("15")) // 150 on 1000
                .build();

        DiscountCalculationResult result = DiscountCalculator.calculate(
                new BigDecimal("1000.00"),
                List.of(percent10, fixed250, percent15),
                false
        );

        assertEquals(new BigDecimal("250.00"), result.getDiscountTotal());
        assertEquals(new BigDecimal("750.00"), result.getAmountDue());
        assertEquals(1, result.getAdjustments().size());
        assertEquals(AdjustmentSource.ADMIN_MANUAL, result.getAdjustments().get(0).getSource());
        assertEquals(new BigDecimal("250.00"), result.getAdjustments().get(0).getAmount());
    }

    @Test
    @DisplayName("Stacking sums discounts capped at base amount")
    void testStackingSumsAndCaps() {
        DiscountCandidate percent20 = DiscountCandidate.builder()
                .source(AdjustmentSource.STUDENT_DISCOUNT)
                .discountType(DiscountType.PERCENT)
                .value(new BigDecimal("20")) // 200 on 1000
                .build();

        DiscountCandidate fixed300 = DiscountCandidate.builder()
                .source(AdjustmentSource.ADMIN_MANUAL)
                .discountType(DiscountType.FIXED)
                .value(new BigDecimal("300.00")) // 300 on 1000
                .build();

        DiscountCandidate fixed600 = DiscountCandidate.builder()
                .source(AdjustmentSource.SIBLING_RULE)
                .discountType(DiscountType.FIXED)
                .value(new BigDecimal("600.00")) // 600 would push to 1100 -> capped at 500
                .build();

        DiscountCalculationResult result = DiscountCalculator.calculate(
                new BigDecimal("1000.00"),
                List.of(percent20, fixed300, fixed600),
                true
        );

        assertEquals(new BigDecimal("1000.00"), result.getDiscountTotal());
        assertEquals(new BigDecimal("0.00"), result.getAmountDue());
        assertEquals(3, result.getAdjustments().size());

        BigDecimal sumOfAdjustments = result.getAdjustments().stream()
                .map(AdjustmentItem::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        assertEquals(new BigDecimal("1000.00"), sumOfAdjustments);
        assertEquals(new BigDecimal("200.00"), result.getAdjustments().get(0).getAmount());
        assertEquals(new BigDecimal("300.00"), result.getAdjustments().get(1).getAmount());
        assertEquals(new BigDecimal("500.00"), result.getAdjustments().get(2).getAmount());
    }

    @Test
    @DisplayName("Randomized property test: 1000 cases assert mathematical invariants")
    void testRandomizedProperty1000Cases() {
        Random rng = new Random(42);

        for (int i = 0; i < 1000; i++) {
            // Random base amount between 10.00 and 100,000.00
            double rawBase = 10.0 + (rng.nextDouble() * 99990.0);
            BigDecimal baseAmount = BigDecimal.valueOf(rawBase).setScale(2, RoundingMode.HALF_UP);

            boolean stacking = rng.nextBoolean();
            int candidateCount = rng.nextInt(6); // 0 to 5 candidates

            List<DiscountCandidate> candidates = new java.util.ArrayList<>();
            for (int c = 0; c < candidateCount; c++) {
                boolean isPercent = rng.nextBoolean();
                AdjustmentSource source = AdjustmentSource.values()[rng.nextInt(AdjustmentSource.values().length)];
                if (isPercent) {
                    double pct = rng.nextDouble() * 120.0; // 0% to 120%
                    candidates.add(DiscountCandidate.builder()
                            .source(source)
                            .discountType(DiscountType.PERCENT)
                            .value(BigDecimal.valueOf(pct).setScale(2, RoundingMode.HALF_UP))
                            .build());
                } else {
                    double fixed = rng.nextDouble() * (rawBase * 1.5);
                    candidates.add(DiscountCandidate.builder()
                            .source(source)
                            .discountType(DiscountType.FIXED)
                            .value(BigDecimal.valueOf(fixed).setScale(2, RoundingMode.HALF_UP))
                            .build());
                }
            }

            DiscountCalculationResult result = DiscountCalculator.calculate(baseAmount, candidates, stacking);

            // Invariant 1: 0 <= discountTotal <= baseAmount
            assertTrue(result.getDiscountTotal().compareTo(BigDecimal.ZERO) >= 0, "Discount cannot be negative: " + result);
            assertTrue(result.getDiscountTotal().compareTo(result.getBaseAmount()) <= 0, "Discount cannot exceed base: " + result);

            // Invariant 2: amountDue >= 0
            assertTrue(result.getAmountDue().compareTo(BigDecimal.ZERO) >= 0, "Amount due cannot be negative: " + result);

            // Invariant 3: amountDue = baseAmount - discountTotal
            assertEquals(result.getBaseAmount().subtract(result.getDiscountTotal()), result.getAmountDue());

            // Invariant 4: breakdown sum == discountTotal
            BigDecimal sumOfAdjustments = result.getAdjustments().stream()
                    .map(AdjustmentItem::getAmount)
                    .reduce(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), BigDecimal::add);
            assertEquals(result.getDiscountTotal(), sumOfAdjustments);

            // Invariant 5: Scales are 2
            assertEquals(2, result.getDiscountTotal().scale());
            assertEquals(2, result.getAmountDue().scale());
            for (AdjustmentItem item : result.getAdjustments()) {
                assertEquals(AdjustmentType.DISCOUNT, item.getType());
                assertEquals(2, item.getAmount().scale());
                assertTrue(item.getAmount().compareTo(BigDecimal.ZERO) > 0);
            }
        }
    }
}
