package com.schoolpay.fee;

import com.schoolpay.model.LateFeeType;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.*;

class LateFeeCalculatorTest {

    @Test
    @DisplayName("Flat late fee returns exact flat amount rounded HALF_UP")
    void testFlatLateFee() {
        BigDecimal base = new BigDecimal("1500.00");
        BigDecimal flatFee = new BigDecimal("100.00");

        BigDecimal fee = LateFeeCalculator.calculateLateFee(
                base, LateFeeType.FLAT, flatFee, null, null);

        assertEquals(new BigDecimal("100.00"), fee);
    }

    @Test
    @DisplayName("Percentage late fee calculates correct percentage of base amount")
    void testPercentLateFee() {
        BigDecimal base = new BigDecimal("2500.00");
        BigDecimal percent = new BigDecimal("5.00"); // 5% of 2500 = 125.00

        BigDecimal fee = LateFeeCalculator.calculateLateFee(
                base, LateFeeType.PERCENT, null, percent, null);

        assertEquals(new BigDecimal("125.00"), fee);
    }

    @Test
    @DisplayName("Percentage late fee respects cap maxAmount")
    void testPercentLateFeeCap() {
        BigDecimal base = new BigDecimal("5000.00");
        BigDecimal percent = new BigDecimal("10.00"); // 10% of 5000 = 500.00
        BigDecimal cap = new BigDecimal("200.00");

        BigDecimal fee = LateFeeCalculator.calculateLateFee(
                base, LateFeeType.PERCENT, null, percent, cap);

        assertEquals(new BigDecimal("200.00"), fee);
    }

    @Test
    @DisplayName("Half-up rounding for odd percentage amounts")
    void testRoundingHalfUp() {
        // 3.33% of 1000.00 = 33.30
        BigDecimal fee = LateFeeCalculator.calculateLateFee(
                new BigDecimal("1000.00"), LateFeeType.PERCENT, null, new BigDecimal("3.33"), null);
        assertEquals(new BigDecimal("33.30"), fee);

        // 3.335% of 100.00 = 3.335 -> 3.34
        BigDecimal feeRound = LateFeeCalculator.calculateLateFee(
                new BigDecimal("100.00"), LateFeeType.PERCENT, null, new BigDecimal("3.335"), null);
        assertEquals(new BigDecimal("3.34"), feeRound);
    }

    @Test
    @DisplayName("Zero or negative base or fee returns ZERO")
    void testZeroOrNegative() {
        assertEquals(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                LateFeeCalculator.calculateLateFee(BigDecimal.ZERO, LateFeeType.FLAT, new BigDecimal("50.00"), null, null));
        assertEquals(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                LateFeeCalculator.calculateLateFee(null, LateFeeType.FLAT, new BigDecimal("50.00"), null, null));
        assertEquals(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                LateFeeCalculator.calculateLateFee(new BigDecimal("1000.00"), null, null, null, null));
    }

    @Test
    @DisplayName("isCategoryEligible correctly matches case-insensitive categories")
    void testCategoryEligible() {
        assertTrue(LateFeeCalculator.isCategoryEligible("TUITION", "TUITION,TRANSPORT,MEAL"));
        assertTrue(LateFeeCalculator.isCategoryEligible("transport", "TUITION, TRANSPORT, MEAL"));
        assertTrue(LateFeeCalculator.isCategoryEligible("TUITION", null)); // null allows all
        assertTrue(LateFeeCalculator.isCategoryEligible("TUITION", "")); // blank allows all
        assertFalse(LateFeeCalculator.isCategoryEligible("REGISTRATION", "TUITION, TRANSPORT"));
    }

    @Test
    @DisplayName("Property-based test: 1,000 randomized fee calculations never exceed cap or produce negative fee")
    void testRandomizedLateFeeCalculations() {
        Random rand = new Random(12345);
        for (int i = 0; i < 1000; i++) {
            BigDecimal base = BigDecimal.valueOf(10 + rand.nextInt(100000));
            LateFeeType type = rand.nextBoolean() ? LateFeeType.FLAT : LateFeeType.PERCENT;
            BigDecimal flat = BigDecimal.valueOf(rand.nextInt(500));
            BigDecimal percent = BigDecimal.valueOf(rand.nextDouble() * 30.0);
            BigDecimal maxAmount = rand.nextBoolean() ? BigDecimal.valueOf(50 + rand.nextInt(300)) : null;

            BigDecimal fee = LateFeeCalculator.calculateLateFee(base, type, flat, percent, maxAmount);

            assertNotNull(fee);
            assertTrue(fee.compareTo(BigDecimal.ZERO) >= 0, "Fee should never be negative");
            assertEquals(2, fee.scale(), "Fee scale must be 2");

            if (maxAmount != null && maxAmount.compareTo(BigDecimal.ZERO) > 0) {
                assertTrue(fee.compareTo(maxAmount) <= 0,
                        "Fee " + fee + " exceeded cap " + maxAmount);
            }
        }
    }
}
