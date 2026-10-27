package com.schoolpay.fee;

import com.schoolpay.model.PlatformFeeMode;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.*;

class PlatformFeeCalculatorTest {

    @Test
    @DisplayName("Mode NONE produces zero fee and gross equals principal")
    void testModeNone() {
        BigDecimal principal = new BigDecimal("1000.00");
        PlatformFeeCalculator.PlatformFeeResult result = PlatformFeeCalculator.calculate(
                principal, PlatformFeeMode.NONE, new BigDecimal("2.50"), new BigDecimal("10.00"), null, null);

        assertEquals(new BigDecimal("0.00"), result.feeAmount());
        assertEquals(principal, result.grossAmount());
        assertEquals(PlatformFeeMode.NONE, result.mode());
    }

    @Test
    @DisplayName("Mode ADDED_TO_PARENT adds fee to gross amount")
    void testAddedToParent() {
        BigDecimal principal = new BigDecimal("1000.00");
        // percent 1.5% = 15.00, flat = 5.00 -> total fee = 20.00
        PlatformFeeCalculator.PlatformFeeResult result = PlatformFeeCalculator.calculate(
                principal, PlatformFeeMode.ADDED_TO_PARENT, new BigDecimal("1.50"), new BigDecimal("5.00"), null, null);

        assertEquals(new BigDecimal("20.00"), result.feeAmount());
        assertEquals(new BigDecimal("1020.00"), result.grossAmount());
    }

    @Test
    @DisplayName("Mode DEDUCTED_FROM_SCHOOL keeps gross equal to principal (school absorbs)")
    void testDeductedFromSchool() {
        BigDecimal principal = new BigDecimal("1000.00");
        PlatformFeeCalculator.PlatformFeeResult result = PlatformFeeCalculator.calculate(
                principal, PlatformFeeMode.DEDUCTED_FROM_SCHOOL, new BigDecimal("2.00"), BigDecimal.ZERO, null, null);

        assertEquals(new BigDecimal("20.00"), result.feeAmount());
        assertEquals(new BigDecimal("1000.00"), result.grossAmount()); // Parent pays 1000.00
    }

    @Test
    @DisplayName("Platform fee respects minFee and maxFee bounds")
    void testMinMaxBounds() {
        BigDecimal principal = new BigDecimal("10000.00");
        BigDecimal minFee = new BigDecimal("10.00");
        BigDecimal maxFee = new BigDecimal("50.00");

        // 2% of 10000 = 200.00 -> capped at 50.00
        PlatformFeeCalculator.PlatformFeeResult resMax = PlatformFeeCalculator.calculate(
                principal, PlatformFeeMode.ADDED_TO_PARENT, new BigDecimal("2.00"), BigDecimal.ZERO, minFee, maxFee);
        assertEquals(new BigDecimal("50.00"), resMax.feeAmount());

        // 0.05% of 100.00 = 0.05 -> raised to minFee 10.00
        PlatformFeeCalculator.PlatformFeeResult resMin = PlatformFeeCalculator.calculate(
                new BigDecimal("100.00"), PlatformFeeMode.ADDED_TO_PARENT, new BigDecimal("0.05"), BigDecimal.ZERO, minFee, maxFee);
        assertEquals(new BigDecimal("10.00"), resMin.feeAmount());
    }

    @Test
    @DisplayName("Property-based test: 1,000 randomized fee calculations uphold invariant: gross >= principal for ADDED_TO_PARENT and gross == principal for DEDUCTED/NONE")
    void testRandomizedPlatformFeeCalculations() {
        Random rand = new Random(54321);
        for (int i = 0; i < 1000; i++) {
            BigDecimal principal = BigDecimal.valueOf(100 + rand.nextInt(50000)).setScale(2, RoundingMode.HALF_UP);
            PlatformFeeMode[] modes = PlatformFeeMode.values();
            PlatformFeeMode mode = modes[rand.nextInt(modes.length)];

            BigDecimal percent = BigDecimal.valueOf(rand.nextDouble() * 10.0);
            BigDecimal flat = BigDecimal.valueOf(rand.nextInt(50));
            BigDecimal minFee = rand.nextBoolean() ? BigDecimal.valueOf(rand.nextInt(15)) : null;
            BigDecimal maxFee = rand.nextBoolean() ? BigDecimal.valueOf(50 + rand.nextInt(200)) : null;

            PlatformFeeCalculator.PlatformFeeResult res = PlatformFeeCalculator.calculate(
                    principal, mode, percent, flat, minFee, maxFee);

            assertNotNull(res);
            assertTrue(res.feeAmount().compareTo(BigDecimal.ZERO) >= 0);

            if (mode == PlatformFeeMode.NONE) {
                assertEquals(new BigDecimal("0.00"), res.feeAmount());
                assertEquals(principal, res.grossAmount());
            } else if (mode == PlatformFeeMode.ADDED_TO_PARENT) {
                assertEquals(principal.add(res.feeAmount()), res.grossAmount());
                assertTrue(res.grossAmount().compareTo(principal) >= 0);
            } else if (mode == PlatformFeeMode.DEDUCTED_FROM_SCHOOL) {
                assertEquals(principal, res.grossAmount());
            }

            if (maxFee != null && maxFee.compareTo(BigDecimal.ZERO) > 0 && res.feeAmount().compareTo(BigDecimal.ZERO) > 0) {
                assertTrue(res.feeAmount().compareTo(maxFee) <= 0);
            }
        }
    }
}
