package com.schoolpay.fee;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;

/**
 * Pure, stateless date calculation engine for due dates, grace periods, and early discount deadlines.
 * Operates strictly in the Africa/Addis_Ababa timezone with automatic month-end clamping.
 */
public final class DueDateCalculator {

    public static final ZoneId ADDIS_ABABA_ZONE = ZoneId.of("Africa/Addis_Ababa");

    private DueDateCalculator() {
        // Utility class
    }

    public static LocalDate getTodayInAddis() {
        return LocalDate.now(ADDIS_ABABA_ZONE);
    }

    /**
     * Calculates the due date for a specific year, month, and configured due day of month.
     * Automatically clamps to the last day of the month if dueDayOfMonth exceeds the month's length
     * (e.g. Feb 30 -> Feb 28/29, April 31 -> April 30).
     */
    public static LocalDate calculateDueDate(int year, int month, int dueDayOfMonth) {
        if (month < 1 || month > 12) {
            throw new IllegalArgumentException("Month must be between 1 and 12, got: " + month);
        }
        if (dueDayOfMonth < 1 || dueDayOfMonth > 31) {
            throw new IllegalArgumentException("Due day of month must be between 1 and 31, got: " + dueDayOfMonth);
        }

        int daysInMonth = YearMonth.of(year, month).lengthOfMonth();
        int clampedDay = Math.min(dueDayOfMonth, daysInMonth);
        return LocalDate.of(year, month, clampedDay);
    }

    /**
     * Determines whether a charge is past due, taking into account grace period.
     * Returns true if and only if: today > dueDate + gracePeriodDays.
     * Charges without a due date are never past due.
     */
    public static boolean isPastDue(LocalDate dueDate, int gracePeriodDays, LocalDate today) {
        if (dueDate == null) {
            return false;
        }
        if (gracePeriodDays < 0) {
            throw new IllegalArgumentException("Grace period days cannot be negative");
        }
        LocalDate deadlineWithGrace = dueDate.plusDays(gracePeriodDays);
        return today.isAfter(deadlineWithGrace);
    }

    public static LocalDate calculateGraceCutoff(LocalDate dueDate, int gracePeriodDays) {
        if (dueDate == null) {
            return null;
        }
        return dueDate.plusDays(Math.max(0, gracePeriodDays));
    }

    public static boolean isOverdue(LocalDate dueDate, int gracePeriodDays, LocalDate today) {
        return isPastDue(dueDate, Math.max(0, gracePeriodDays), today);
    }

    public static boolean isEligibleForEarlyDiscount(LocalDate dueDate, int earlyDiscountDaysBeforeDue, LocalDate paymentDate) {
        if (dueDate == null || paymentDate == null) {
            return false;
        }
        if (earlyDiscountDaysBeforeDue < 0) {
            return false;
        }
        LocalDate cutoffDate = dueDate.minusDays(earlyDiscountDaysBeforeDue);
        return !paymentDate.isAfter(cutoffDate);
    }

    public static boolean isEarlyDiscountEligible(LocalDate dueDate, Integer earlyDiscountDaysBeforeDue, LocalDate paymentDate) {
        if (earlyDiscountDaysBeforeDue == null) {
            return false;
        }
        return isEligibleForEarlyDiscount(dueDate, earlyDiscountDaysBeforeDue, paymentDate);
    }

    public static LocalDate calculatePreDueReminderDate(LocalDate dueDate, int reminderDays) {
        if (dueDate == null) {
            return null;
        }
        return dueDate.minusDays(Math.max(0, reminderDays));
    }
}
