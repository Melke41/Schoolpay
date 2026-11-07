package com.schoolpay.util;

import org.jsoup.Jsoup;
import org.jsoup.safety.Safelist;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;

@Component
public class InputSanitizer {

    // Clean HTML and script tags from text input
    public String sanitizeText(String input) {
        if (input == null) return null;
        // Strip script and style tags along with their inner contents
        String stripped = input.replaceAll("(?is)<script.*?>.*?</script>", "");
        stripped = stripped.replaceAll("(?is)<style.*?>.*?</style>", "");
        // Strip all remaining HTML tags
        String cleaned = Jsoup.clean(stripped, Safelist.none());
        // Trim whitespace
        cleaned = cleaned.trim();
        // Normalize whitespace
        cleaned = cleaned.replaceAll("\\s+", " ");
        return cleaned;
    }

    // Sanitize and validate phone numbers
    public String sanitizePhone(String phone) {
        if (phone == null) return null;
        String trimmed = phone.trim();
        // Reject invalid/malicious characters
        if (trimmed.matches(".*[^0-9+\\-\\s()].*")) {
            throw new IllegalArgumentException(
                "Invalid phone number format. " +
                "Use format: 09XXXXXXXX or 07XXXXXXXX");
        }
        // Remove all non-digit characters except +
        String cleaned = trimmed.replaceAll("[^\\d+]", "");
        // Validate Ethiopian format
        if (!cleaned.matches("^(\\+251|251|0)[79]\\d{8}$")) {
            throw new IllegalArgumentException(
                "Invalid phone number format. " +
                "Use format: 09XXXXXXXX or 07XXXXXXXX");
        }
        return cleaned;
    }

    // Sanitize names — allow letters, spaces, 
    // hyphens, apostrophes (for Ethiopian names)
    public String sanitizeName(String name) {
        if (name == null) return null;
        String cleaned = sanitizeText(name);
        if (!cleaned.matches("^[\\p{L}\\s'\\-\\.]{2,100}$")) {
            throw new IllegalArgumentException(
                "Name contains invalid characters");
        }
        return cleaned;
    }

    // Sanitize grade input
    public String sanitizeGrade(String grade) {
        if (grade == null) return null;
        String cleaned = sanitizeText(grade);
        // Allow: Grade 1-12, KG, Nursery, etc.
        if (cleaned.length() > 20) {
            throw new IllegalArgumentException(
                "Grade value too long");
        }
        return cleaned;
    }

    // Sanitize monetary amount
    public BigDecimal sanitizeAmount(BigDecimal amount) {
        if (amount == null) return null;
        // Must be positive
        if (amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException(
                "Amount must be greater than zero");
        }
        // Maximum reasonable school fee
        if (amount.compareTo(new BigDecimal("100000")) > 0) {
            throw new IllegalArgumentException(
                "Amount exceeds maximum allowed value");
        }
        // Round to 2 decimal places
        return amount.setScale(2, RoundingMode.HALF_UP);
    }

    // Sanitize free text (notes, descriptions)
    public String sanitizeNotes(String notes) {
        if (notes == null) return null;
        String cleaned = sanitizeText(notes);
        if (cleaned.length() > 500) {
            return cleaned.substring(0, 500);
        }
        return cleaned;
    }

    // Validate year is reasonable (supports both Ethiopian and Gregorian academic years)
    public void validateYear(Integer year) {
        if (year == null) {
            throw new IllegalArgumentException("Year cannot be null");
        }
        int currentGregorianYear = LocalDate.now().getYear();
        int currentEthiopianYear = EthiopianCalendarUtil.getCurrentEthiopianYear();
        boolean validEthiopian = year >= 2015 && year <= currentEthiopianYear + 2;
        boolean validGregorian = year >= 2020 && year <= currentGregorianYear + 1;
        if (!validEthiopian && !validGregorian) {
            throw new IllegalArgumentException("Invalid year: " + year);
        }
    }

    // Validate month is 1-12
    public void validateMonth(Integer month) {
        if (month == null || month < 1 || month > 12) {
            throw new IllegalArgumentException(
                "Invalid month: " + month +
                ". Must be between 1 and 12.");
        }
    }
}
