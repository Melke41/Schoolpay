package com.schoolpay;

import com.schoolpay.model.School;
import com.schoolpay.service.EnrollmentPricing;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.time.YearMonth;
import static org.junit.jupiter.api.Assertions.*;

class EnrollmentPricingTest {
    private final YearMonth month = YearMonth.of(2028, 2);
    @Test void pricesAndOverrides() {
        for (long count : new long[]{0,1,249,250})
            assertEquals(new BigDecimal("1500.00"), EnrollmentPricing.quote(count,null,month,null).amount());
        assertEquals(new BigDecimal("1505.00"), EnrollmentPricing.quote(251,null,month,null).amount());
        assertEquals(new BigDecimal("4250.00"), EnrollmentPricing.quote(800,null,month,null).amount());
        assertEquals(new BigDecimal("999.00"), EnrollmentPricing.quote(800,BigDecimal.valueOf(999),month,null).amount());
    }
    @Test void leapDayAndInclusiveTrial() {
        var school = School.builder().subscriptionStatus("TRIAL").trialThrough(month.atDay(28)).build();
        assertTrue(EnrollmentPricing.free(school,month.atDay(28)));
        assertFalse(EnrollmentPricing.free(school,month.atDay(29)));
        var quote = EnrollmentPricing.quote(800,null,month,school.getTrialThrough());
        assertEquals(month.atDay(29),quote.from());
        assertEquals(new BigDecimal("146.55"),quote.amount());
        assertThrows(IllegalArgumentException.class, () -> EnrollmentPricing.quote(800,null,month,month.atEndOfMonth()));
    }
}
