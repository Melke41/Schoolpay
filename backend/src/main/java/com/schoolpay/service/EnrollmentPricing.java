package com.schoolpay.service;

import com.schoolpay.model.School;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;

/** Snapshot the count and price on issue. Amounts are in ETB. */
public record EnrollmentPricing(long students, BigDecimal monthly, LocalDate from, BigDecimal amount) {
    public static LocalDate trialThrough(School school) {
        if (school.getTrialThrough() != null) return school.getTrialThrough();
        return "TRIAL".equalsIgnoreCase(school.getSubscriptionStatus()) ? school.getSubscriptionEndDate() : null;
    }

    public static boolean free(School school, LocalDate day) {
        LocalDate end = trialThrough(school);
        return end == null ? "TRIAL".equalsIgnoreCase(school.getSubscriptionStatus()) : !day.isAfter(end);
    }

    public static EnrollmentPricing quote(long count, BigDecimal fixed, YearMonth period, LocalDate trialEnd) {
        if (count < 0) throw new IllegalArgumentException("Invalid enrollment");
        BigDecimal rate = fixed != null ? fixed : BigDecimal.valueOf(1500)
                .add(BigDecimal.valueOf(Math.max(0, count - 250)).multiply(BigDecimal.valueOf(5)));
        if (rate.signum() <= 0) throw new IllegalArgumentException("Monthly rate must be positive");
        rate = rate.setScale(2, RoundingMode.UNNECESSARY);
        LocalDate start = period.atDay(1);
        if (trialEnd != null && !trialEnd.isBefore(start)) start = trialEnd.plusDays(1);
        if (start.isAfter(period.atEndOfMonth())) throw new IllegalArgumentException("Period covered by trial");
        int days = period.lengthOfMonth();
        BigDecimal amount = rate.multiply(BigDecimal.valueOf(days - start.getDayOfMonth() + 1))
                .divide(BigDecimal.valueOf(days), 2, RoundingMode.HALF_UP);
        return new EnrollmentPricing(count, rate, start, amount);
    }
}
