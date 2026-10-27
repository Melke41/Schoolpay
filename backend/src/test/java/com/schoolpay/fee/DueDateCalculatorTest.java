package com.schoolpay.fee;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.Month;
import java.time.YearMonth;
import java.util.Random;

import static org.junit.jupiter.api.Assertions.*;

class DueDateCalculatorTest {

    @Test
    @DisplayName("calculateDueDate clamps day to month length")
    void testCalculateDueDateClamping() {
        // February in non-leap year (e.g. 2025) has 28 days
        LocalDate febNonLeap = DueDateCalculator.calculateDueDate(2025, 2, 31);
        assertEquals(LocalDate.of(2025, 2, 28), febNonLeap);

        // February in leap year (2024) has 29 days
        LocalDate febLeap = DueDateCalculator.calculateDueDate(2024, 2, 31);
        assertEquals(LocalDate.of(2024, 2, 29), febLeap);

        // April has 30 days
        LocalDate apr = DueDateCalculator.calculateDueDate(2025, 4, 31);
        assertEquals(LocalDate.of(2025, 4, 30), apr);

        // Normal day within month
        LocalDate normal = DueDateCalculator.calculateDueDate(2025, 5, 15);
        assertEquals(LocalDate.of(2025, 5, 15), normal);
    }

    @Test
    @DisplayName("calculateGraceCutoff adds grace days to due date")
    void testCalculateGraceCutoff() {
        LocalDate dueDate = LocalDate.of(2026, 10, 10);
        assertEquals(dueDate, DueDateCalculator.calculateGraceCutoff(dueDate, 0));
        assertEquals(LocalDate.of(2026, 10, 15), DueDateCalculator.calculateGraceCutoff(dueDate, 5));
        assertEquals(LocalDate.of(2026, 10, 10), DueDateCalculator.calculateGraceCutoff(dueDate, -3));
        assertNull(DueDateCalculator.calculateGraceCutoff(null, 5));
    }

    @Test
    @DisplayName("isOverdue correctly checks whether date is strictly past grace period")
    void testIsOverdue() {
        LocalDate dueDate = LocalDate.of(2026, 10, 10);
        int graceDays = 3; // cutoff = 2026-10-13

        // Before due date
        assertFalse(DueDateCalculator.isOverdue(dueDate, graceDays, LocalDate.of(2026, 10, 9)));
        // On due date
        assertFalse(DueDateCalculator.isOverdue(dueDate, graceDays, LocalDate.of(2026, 10, 10)));
        // In grace period
        assertFalse(DueDateCalculator.isOverdue(dueDate, graceDays, LocalDate.of(2026, 10, 13)));
        // First overdue day (cutoff + 1)
        assertTrue(DueDateCalculator.isOverdue(dueDate, graceDays, LocalDate.of(2026, 10, 14)));

        // Null due date is never overdue
        assertFalse(DueDateCalculator.isOverdue(null, 5, LocalDate.of(2026, 10, 20)));
    }

    @Test
    @DisplayName("isEligibleForEarlyDiscount checks payment date vs threshold")
    void testEarlyDiscountEligibility() {
        LocalDate dueDate = LocalDate.of(2026, 10, 25);
        int daysBeforeDue = 5; // threshold = 2026-10-20

        assertTrue(DueDateCalculator.isEligibleForEarlyDiscount(dueDate, daysBeforeDue, LocalDate.of(2026, 10, 19)));
        assertTrue(DueDateCalculator.isEligibleForEarlyDiscount(dueDate, daysBeforeDue, LocalDate.of(2026, 10, 20)));
        assertFalse(DueDateCalculator.isEligibleForEarlyDiscount(dueDate, daysBeforeDue, LocalDate.of(2026, 10, 21)));

        // 0 days before due: eligible on or before due date
        assertTrue(DueDateCalculator.isEligibleForEarlyDiscount(dueDate, 0, LocalDate.of(2026, 10, 25)));
        assertFalse(DueDateCalculator.isEligibleForEarlyDiscount(dueDate, 0, LocalDate.of(2026, 10, 26)));

        assertFalse(DueDateCalculator.isEligibleForEarlyDiscount(null, 5, LocalDate.of(2026, 10, 20)));
    }

    @Test
    @DisplayName("calculatePreDueReminderDate returns dueDate minus days")
    void testPreDueReminderDate() {
        LocalDate dueDate = LocalDate.of(2026, 10, 10);
        assertEquals(LocalDate.of(2026, 10, 7), DueDateCalculator.calculatePreDueReminderDate(dueDate, 3));
        assertNull(DueDateCalculator.calculatePreDueReminderDate(null, 3));
    }

    @Test
    @DisplayName("Property-based test: 1,000 randomized due date calculations never throw and always clamp properly")
    void testRandomizedDueDateCalculations() {
        Random rand = new Random(42);
        for (int i = 0; i < 1000; i++) {
            int year = 2000 + rand.nextInt(100);
            int month = 1 + rand.nextInt(12);
            int requestedDay = 1 + rand.nextInt(31); // 1 to 31
            LocalDate result = DueDateCalculator.calculateDueDate(year, month, requestedDay);
            assertNotNull(result);
            assertEquals(year, result.getYear());
            assertEquals(month, result.getMonthValue());

            int maxDaysInMonth = YearMonth.of(year, month).lengthOfMonth();
            assertTrue(result.getDayOfMonth() >= 1 && result.getDayOfMonth() <= maxDaysInMonth,
                    "Day should be clamped between 1 and " + maxDaysInMonth + " but was " + result.getDayOfMonth());
        }
    }
}
