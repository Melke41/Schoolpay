package com.schoolpay.security;

import com.schoolpay.util.InputSanitizer;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

public class SqlInjectionAuditTest extends com.schoolpay.AbstractPostgresIT {

    @Autowired
    private InputSanitizer inputSanitizer;

    @Test
    public void testStudentCreationSanitizesInput() {
        // Test that HTML injection in name is stripped
        String maliciousName = "<script>alert('xss')</script>Test Name";
        String sanitized = inputSanitizer.sanitizeText(maliciousName);
        assertFalse(sanitized.contains("<script>"));
        assertFalse(sanitized.contains("alert"));
    }

    @Test
    public void testPhoneValidationRejectsInvalid() {
        assertThrows(IllegalArgumentException.class, () ->
            inputSanitizer.sanitizePhone("' OR 1=1--"));
        assertThrows(IllegalArgumentException.class, () ->
            inputSanitizer.sanitizePhone("12345"));
        assertThrows(IllegalArgumentException.class, () ->
            inputSanitizer.sanitizePhone("0911000003; DROP TABLE users;"));
    }

    @Test
    public void testAmountValidationRejectsNegative() {
        assertThrows(IllegalArgumentException.class, () ->
            inputSanitizer.sanitizeAmount(new BigDecimal("-100")));
        assertThrows(IllegalArgumentException.class, () ->
            inputSanitizer.sanitizeAmount(new BigDecimal("0")));
        assertThrows(IllegalArgumentException.class, () ->
            inputSanitizer.sanitizeAmount(new BigDecimal("999999")));
    }

    @Test
    public void testValidPhoneFormats() {
        // Ethiopian phone formats that should pass
        assertDoesNotThrow(() -> 
            inputSanitizer.sanitizePhone("0911000003"));
        assertDoesNotThrow(() -> 
            inputSanitizer.sanitizePhone("0711000003"));
        assertDoesNotThrow(() -> 
            inputSanitizer.sanitizePhone("+251911000003"));
    }

    @Test 
    public void testYearValidation() {
        assertThrows(IllegalArgumentException.class, () ->
            inputSanitizer.validateYear(2010));
        assertThrows(IllegalArgumentException.class, () ->
            inputSanitizer.validateYear(2099));
        assertDoesNotThrow(() -> 
            inputSanitizer.validateYear(2026));
        assertDoesNotThrow(() -> 
            inputSanitizer.validateYear(2017));
    }
}
