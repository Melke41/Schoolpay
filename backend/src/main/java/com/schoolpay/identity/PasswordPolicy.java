package com.schoolpay.identity;

import com.schoolpay.exception.ConflictException;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

public final class PasswordPolicy {
    private PasswordPolicy() {}

    public static void validate(String value,String phone) {
        if (value==null || value.codePointCount(0,value.length())<12 ||
                value.getBytes(StandardCharsets.UTF_8).length>72 ||
                value.codePoints().distinct().count()<6 || value.codePoints().anyMatch(Character::isISOControl) ||
                value.toLowerCase(Locale.ROOT).matches("(password|schoolpay|administrator|qwerty|letmein)[^a-z]*") ||
                (phone!=null && !phone.isBlank() && value.contains(phone))) {
            throw new ConflictException("Use a unique passphrase of 12 or more characters, up to 72 UTF-8 bytes. Avoid your phone, common passwords and repeated characters.");
        }
    }
}
