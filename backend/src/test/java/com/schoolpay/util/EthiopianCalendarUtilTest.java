package com.schoolpay.util;

import com.schoolpay.model.CalendarType;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.*;

class EthiopianCalendarUtilTest {

    @Test
    @DisplayName("Gregorian to Ethiopian conversion matches known reference points")
    void testGregorianToEthiopianConversion() {
        // Ethiopian New Year 2017 (Meskerem 1, 2017) = September 11, 2024
        EthiopianCalendarUtil.EthiopianDate date2017 = EthiopianCalendarUtil.toEthiopianDate(LocalDate.of(2024, 9, 11));
        assertEquals(2017, date2017.year());
        assertEquals(1, date2017.month());
        assertEquals(1, date2017.day());
        assertFalse(date2017.isPagume());

        // Ethiopian New Year 2016 (Meskerem 1, 2016) = September 12, 2023 (following 6-day Pagume)
        EthiopianCalendarUtil.EthiopianDate date2016 = EthiopianCalendarUtil.toEthiopianDate(LocalDate.of(2023, 9, 12));
        assertEquals(2016, date2016.year());
        assertEquals(1, date2016.month());
        assertEquals(1, date2016.day());

        // Pagume 5, 2016 = September 10, 2024
        EthiopianCalendarUtil.EthiopianDate pagumeDate = EthiopianCalendarUtil.toEthiopianDate(LocalDate.of(2024, 9, 10));
        assertEquals(2016, pagumeDate.year());
        assertEquals(13, pagumeDate.month());
        assertEquals(5, pagumeDate.day());
        assertTrue(pagumeDate.isPagume());

        // Pagume 6, 2015 (leap year 6th day) = September 11, 2023
        EthiopianCalendarUtil.EthiopianDate pagume6Date = EthiopianCalendarUtil.toEthiopianDate(LocalDate.of(2023, 9, 11));
        assertEquals(2015, pagume6Date.year());
        assertEquals(13, pagume6Date.month());
        assertEquals(6, pagume6Date.day());
        assertTrue(pagume6Date.isPagume());

        // Mid-year: January 1, 2024 = Tahsas 22, 2016
        EthiopianCalendarUtil.EthiopianDate jan1 = EthiopianCalendarUtil.toEthiopianDate(LocalDate.of(2024, 1, 1));
        assertEquals(2016, jan1.year());
        assertEquals(4, jan1.month()); // Tahsas
        assertEquals(22, jan1.day());
    }

    @Test
    @DisplayName("Current Ethiopian date, year, and billing month are within valid boundaries")
    void testCurrentDateAndBillingMonth() {
        EthiopianCalendarUtil.EthiopianDate current = EthiopianCalendarUtil.getCurrentEthiopianDate();
        assertNotNull(current);
        assertTrue(current.year() >= 2016, "Current Ethiopian year should be >= 2016");
        assertTrue(current.month() >= 1 && current.month() <= 13, "Month should be 1-13");
        assertTrue(current.day() >= 1 && current.day() <= 30, "Day should be 1-30");

        int billingMonth = EthiopianCalendarUtil.getCurrentEthiopianBillingMonth();
        assertTrue(billingMonth >= 1 && billingMonth <= 12, "Billing month must always be capped between 1 and 12");

        assertEquals(current.year(), EthiopianCalendarUtil.getCurrentEthiopianYear());
        assertEquals(current.month(), EthiopianCalendarUtil.getCurrentEthiopianMonth());
    }

    @Test
    @DisplayName("Bilingual month names return correct strings for Ethiopian and Gregorian calendars")
    void testBilingualMonthNames() {
        // Ethiopian months (EN and AM)
        assertEquals("Meskerem", EthiopianCalendarUtil.getMonthName(1, CalendarType.ETHIOPIAN, "en"));
        assertEquals("መስከረም", EthiopianCalendarUtil.getMonthName(1, CalendarType.ETHIOPIAN, "am"));
        assertEquals("Nehase", EthiopianCalendarUtil.getMonthName(12, CalendarType.ETHIOPIAN, "en"));
        assertEquals("ነሐሴ", EthiopianCalendarUtil.getMonthName(12, CalendarType.ETHIOPIAN, "am"));
        assertEquals("Pagume", EthiopianCalendarUtil.getMonthName(13, CalendarType.ETHIOPIAN, "en"));
        assertEquals("ጳጉሜ", EthiopianCalendarUtil.getMonthName(13, CalendarType.ETHIOPIAN, "am"));

        // Gregorian months (EN and AM)
        assertEquals("January", EthiopianCalendarUtil.getMonthName(1, CalendarType.GREGORIAN, "en"));
        assertEquals("ጃንዩወሪ", EthiopianCalendarUtil.getMonthName(1, CalendarType.GREGORIAN, "am"));
        assertEquals("December", EthiopianCalendarUtil.getMonthName(12, CalendarType.GREGORIAN, "en"));
        assertEquals("ዲሴምበር", EthiopianCalendarUtil.getMonthName(12, CalendarType.GREGORIAN, "am"));

        // Fallback for null type
        assertEquals("Meskerem", EthiopianCalendarUtil.getMonthName(1, null, "en"));
    }

    @Test
    @DisplayName("Period formatting correctly produces 'Month Year' strings")
    void testPeriodFormatting() {
        assertEquals("Meskerem 2017", EthiopianCalendarUtil.formatPeriod(1, 2017, CalendarType.ETHIOPIAN, "en"));
        assertEquals("መስከረም 2017", EthiopianCalendarUtil.formatPeriod(1, 2017, CalendarType.ETHIOPIAN, "am"));
        assertEquals("January 2025", EthiopianCalendarUtil.formatPeriod(1, 2025, CalendarType.GREGORIAN, "en"));
        assertEquals("ዲሴምበር 2024", EthiopianCalendarUtil.formatPeriod(12, 2024, CalendarType.GREGORIAN, "am"));
    }

    @Test
    @DisplayName("CalendarInfo payload contains complete reference metadata")
    void testCalendarInfoPayload() {
        EthiopianCalendarUtil.CalendarInfo info = EthiopianCalendarUtil.getCalendarInfo();
        assertNotNull(info);
        assertNotNull(info.currentGregorianDate());
        assertNotNull(info.currentEthiopianDate());
        assertTrue(info.currentEthiopianBillingMonth() >= 1 && info.currentEthiopianBillingMonth() <= 12);
        assertEquals(13, info.ethiopianMonths().size());
        assertEquals(12, info.gregorianMonths().size());
        assertTrue(info.supportedCalendarTypes().contains("ETHIOPIAN"));
        assertTrue(info.supportedCalendarTypes().contains("GREGORIAN"));
    }
}
