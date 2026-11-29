package com.schoolpay.util;

import org.springframework.stereotype.Component;

import java.math.BigDecimal;

@Component
public class LogMasker {

    // Mask phone number: 0911000003 → 091****003
    public String maskPhone(String phone) {
        if (phone == null || phone.length() < 7) 
            return "***";
        return phone.substring(0, 3) + 
               "****" + 
               phone.substring(phone.length() - 3);
    }

    // Mask token: eyJhbGci... → eyJ****...
    public String maskToken(String token) {
        if (token == null || token.length() < 10) 
            return "***";
        return token.substring(0, 6) + "****...";
    }

    // Mask amount for logs (keep for audit but hide 
    // in general logs)
    public String maskAmount(BigDecimal amount) {
        if (amount == null) return "***";
        return "ETB " + amount.toPlainString();
    }

    // Mask IP (GDPR-friendly partial masking)
    public String maskIp(String ip) {
        if (ip == null) return "***";
        // IPv4: 192.168.1.100 → 192.168.*.***
        if (ip.matches("\\d+\\.\\d+\\.\\d+\\.\\d+")) {
            String[] parts = ip.split("\\.");
            return parts[0] + "." + 
                   parts[1] + ".*.**";
        }
        return ip.substring(0, 
            Math.min(8, ip.length())) + "***";
    }

    public String maskPayload(String payload) {
        if (payload == null || payload.isBlank()) return "empty";
        return "[PAYLOAD_BYTES=" + payload.length() + "]";
    }

    public String maskChapaKey(String key) {
        if (key == null || key.length() < 10) {
            return "***";
        }
        return key.substring(0, Math.min(8, key.length())) + "****";
    }
}
