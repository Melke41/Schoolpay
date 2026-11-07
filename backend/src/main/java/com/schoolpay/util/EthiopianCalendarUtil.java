package com.schoolpay.util;

import com.schoolpay.model.CalendarType;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;

/**
 * Utility for Ethiopian Academic Calendar calculations, conversions, and period formatting.
 * Uses Julian Day Number (JDN) arithmetic with the standard Ethiopian epoch offset (1723856L).
 */
public final class EthiopianCalendarUtil {

    public static final ZoneId ADDIS_ABABA_ZONE = ZoneId.of("Africa/Addis_Ababa");
    public static final long ETHIOPIAN_EPOCH_JDN = 1723856L;

    private static final String[] ETHIOPIAN_MONTHS_EN = {
            "Meskerem", "Tikimt", "Hidar", "Tahsas", "Tir", "Yakatit",
            "Megabit", "Miazia", "Ginbot", "Sene", "Hamle", "Nehase", "Pagume"
    };

    private static final String[] ETHIOPIAN_MONTHS_AM = {
            "መስከረም", "ጥቅምት", "ኅዳር", "ታኅሣሥ", "ጥር", "የካቲት",
            "መጋቢት", "ሚያዝያ", "ግንቦት", "ሰኔ", "ሐምሌ", "ነሐሴ", "ጳጉሜ"
    };

    private static final String[] GREGORIAN_MONTHS_EN = {
            "January", "February", "March", "April", "May", "June",
            "July", "August", "September", "October", "November", "December"
    };

    private static final String[] GREGORIAN_MONTHS_AM = {
            "ጃንዩወሪ", "ፌብሩወሪ", "ማርች", "ኤፕሪል", "ሜይ", "ጁን",
            "ጁላይ", "ኦገስት", "ሴፕቴምበር", "ኦክቶበር", "ኖቬምበር", "ዲሴምበር"
    };

    private EthiopianCalendarUtil() {
        // Static utility
    }

    /**
     * Immutable Ethiopian date representation.
     */
    public record EthiopianDate(int year, int month, int day) {
        public boolean isPagume() {
            return month == 13;
        }

        @Override
        public String toString() {
            return String.format("%04d-%02d-%02d", year, month, day);
        }
    }

    /**
     * Converts a Gregorian date to Julian Day Number (JDN).
     */
    public static long gregorianToJdn(int year, int month, int day) {
        long a = (14L - month) / 12L;
        long y = year + 4800L - a;
        long m = month + 12L * a - 3L;
        return day + (153L * m + 2L) / 5L + 365L * y + y / 4L - y / 100L + y / 400L - 32045L;
    }

    /**
     * Converts a Julian Day Number (JDN) to an Ethiopian date.
     */
    public static EthiopianDate jdnToEthiopian(long jdn) {
        long jdnOffset = jdn - ETHIOPIAN_EPOCH_JDN;
        long r = jdnOffset % 1461L;
        if (r < 0) {
            r += 1461L;
        }
        long n = (r % 365L) + 365L * (r / 1460L);
        int year = (int) (4L * (jdnOffset / 1461L) + (r / 365L) - (r / 1460L));
        int month = (int) (n / 30L) + 1;
        int day = (int) (n % 30L) + 1;
        return new EthiopianDate(year, month, day);
    }

    /**
     * Converts a Gregorian LocalDate to an Ethiopian date.
     */
    public static EthiopianDate toEthiopianDate(LocalDate date) {
        if (date == null) {
            return getCurrentEthiopianDate();
        }
        long jdn = gregorianToJdn(date.getYear(), date.getMonthValue(), date.getDayOfMonth());
        return jdnToEthiopian(jdn);
    }

    /**
     * Returns the current date in Ethiopia as an EthiopianDate.
     */
    public static EthiopianDate getCurrentEthiopianDate() {
        LocalDate todayInAddis = LocalDate.now(ADDIS_ABABA_ZONE);
        return toEthiopianDate(todayInAddis);
    }

    public static int getCurrentEthiopianYear() {
        return getCurrentEthiopianDate().year();
    }

    public static int getCurrentEthiopianMonth() {
        return getCurrentEthiopianDate().month();
    }

    /**
     * Returns current Ethiopian billing month (1-12).
     * If current month is Pagume (13), it is capped at 12 (Nehase) to match 1-12 monthly billing columns.
     */
    public static int getCurrentEthiopianBillingMonth() {
        return Math.min(12, getCurrentEthiopianMonth());
    }

    /**
     * Returns the month name for the given calendar type and language.
     *
     * @param month 1-13 (1-12 for Gregorian)
     * @param type  ETHIOPIAN or GREGORIAN
     * @param lang  "am" or "en" (default: "en")
     */
    public static String getMonthName(int month, CalendarType type, String lang) {
        boolean isAmharic = "am".equalsIgnoreCase(lang);
        CalendarType effectiveType = type != null ? type : CalendarType.ETHIOPIAN;

        if (effectiveType == CalendarType.GREGORIAN) {
            if (month < 1 || month > 12) {
                return "Month " + month;
            }
            return isAmharic ? GREGORIAN_MONTHS_AM[month - 1] : GREGORIAN_MONTHS_EN[month - 1];
        } else {
            if (month < 1 || month > 13) {
                return "Month " + month;
            }
            return isAmharic ? ETHIOPIAN_MONTHS_AM[month - 1] : ETHIOPIAN_MONTHS_EN[month - 1];
        }
    }

    /**
     * Formats a billing period as "MonthName Year" according to calendar type and language.
     */
    public static String formatPeriod(int month, int year, CalendarType type, String lang) {
        String monthName = getMonthName(month, type, lang);
        return monthName + " " + year;
    }

    public static String formatPeriod(int month, int year, CalendarType type) {
        return formatPeriod(month, year, type, "en");
    }

    /**
     * DTO containing comprehensive calendar reference data for public API consumers.
     */
    public record MonthItem(int month, String enName, String amName) {}

    public record CalendarInfo(
            String currentGregorianDate,
            int currentGregorianYear,
            int currentGregorianMonth,
            int currentGregorianDay,
            String currentEthiopianDate,
            int currentEthiopianYear,
            int currentEthiopianMonth,
            int currentEthiopianBillingMonth,
            int currentEthiopianDay,
            String currentEthiopianMonthNameEn,
            String currentEthiopianMonthNameAm,
            List<MonthItem> ethiopianMonths,
            List<MonthItem> gregorianMonths,
            List<String> supportedCalendarTypes
    ) {}

    public static CalendarInfo getCalendarInfo() {
        LocalDate now = LocalDate.now(ADDIS_ABABA_ZONE);
        EthiopianDate ethDate = toEthiopianDate(now);

        List<MonthItem> ethMonths = new ArrayList<>();
        for (int i = 1; i <= 13; i++) {
            ethMonths.add(new MonthItem(i, ETHIOPIAN_MONTHS_EN[i - 1], ETHIOPIAN_MONTHS_AM[i - 1]));
        }

        List<MonthItem> gregMonths = new ArrayList<>();
        for (int i = 1; i <= 12; i++) {
            gregMonths.add(new MonthItem(i, GREGORIAN_MONTHS_EN[i - 1], GREGORIAN_MONTHS_AM[i - 1]));
        }

        return new CalendarInfo(
                now.toString(),
                now.getYear(),
                now.getMonthValue(),
                now.getDayOfMonth(),
                ethDate.toString(),
                ethDate.year(),
                ethDate.month(),
                Math.min(12, ethDate.month()),
                ethDate.day(),
                getMonthName(ethDate.month(), CalendarType.ETHIOPIAN, "en"),
                getMonthName(ethDate.month(), CalendarType.ETHIOPIAN, "am"),
                Collections.unmodifiableList(ethMonths),
                Collections.unmodifiableList(gregMonths),
                List.of(CalendarType.ETHIOPIAN.name(), CalendarType.GREGORIAN.name())
        );
    }
}
