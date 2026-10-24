package com.schoolpay.util;

public final class PhoneNormalizer {

    private PhoneNormalizer() {
    }

    /**
     * Normalizes Ethiopian phone numbers into canonical E.164 format (+251XXXXXXXXX).
     */
    public static String normalize(String phone) {
        if (phone == null || phone.isBlank()) {
            return "";
        }
        String cleaned = phone.replaceAll("[^\\d+]", "");
        if (cleaned.startsWith("09") || cleaned.startsWith("07")) {
            return "+251" + cleaned.substring(1);
        }
        if (cleaned.startsWith("251")) {
            return "+" + cleaned;
        }
        if (cleaned.startsWith("+251")) {
            return cleaned;
        }
        return cleaned;
    }
}
