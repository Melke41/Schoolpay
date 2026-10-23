package com.schoolpay.monitoring;

import com.schoolpay.exception.IllegalPaymentStateException;
import com.schoolpay.exception.RateLimitExceededException;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.exception.UnauthorizedException;
import io.sentry.Hint;
import io.sentry.SentryEvent;
import io.sentry.protocol.Message;
import io.sentry.protocol.Request;
import io.sentry.protocol.SentryException;
import io.sentry.protocol.User;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;

import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class SentryEventScrubberTest {

    private SentryEventScrubber scrubber;

    @BeforeEach
    void setUp() {
        scrubber = new SentryEventScrubber();
        MDC.clear();
    }

    @AfterEach
    void tearDown() {
        MDC.clear();
    }

    @Test
    @DisplayName("Should scrub Ethiopian phone numbers in multiple formats")
    void testScrubEthiopianPhoneNumbers() {
        String[] phones = {
                "0911000003",
                "+251911000003",
                "251911000003",
                "0712345678",
                "+251712345678",
                "0911-000-003",
                "+251 91 100 0003"
        };

        for (String phone : phones) {
            String rawMessage = "Failed payment attempt for parent phone " + phone + " at school gate";
            String scrubbed = scrubber.scrubText(rawMessage);

            assertFalse(scrubbed.contains(phone), "Phone " + phone + " must not survive scrubbing! Result: " + scrubbed);
            assertTrue(scrubbed.contains("[PHONE_REDACTED]"), "Result must contain [PHONE_REDACTED]");
        }
    }

    @Test
    @DisplayName("Should scrub JWT tokens, PINs, Passwords, and Authorization headers")
    void testScrubSecretsAndTokens() {
        String jwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkF5ZWxlIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";
        String pin = "1234";
        String password = "SuperSecretPassword123!";
        String authHeader = "Bearer " + jwt;

        String rawMessage = "Auth failure with header: " + authHeader + ", pin=" + pin + ", password=" + password;
        String scrubbed = scrubber.scrubText(rawMessage);

        assertFalse(scrubbed.contains(jwt), "JWT must not survive in scrubbed text");
        assertFalse(scrubbed.contains(password), "Password must not survive in scrubbed text");
        assertFalse(scrubbed.contains("pin=" + pin), "PIN must not survive in scrubbed text");
        assertTrue(scrubbed.contains("[JWT_REDACTED]") || scrubbed.contains("[REDACTED]"));
        assertTrue(scrubbed.contains("[PASSWORD_REDACTED]"));
        assertTrue(scrubbed.contains("[PIN_REDACTED]"));
    }

    @Test
    @DisplayName("Should drop expected 4xx business exceptions")
    void testDropExpectedBusinessExceptions() {
        Hint hint = new Hint();

        // 404
        SentryEvent event404 = new SentryEvent(new ResourceNotFoundException("Student not found"));
        assertNull(scrubber.execute(event404, hint), "ResourceNotFoundException should be dropped");

        // 429
        SentryEvent event429 = new SentryEvent(new RateLimitExceededException("Too many requests"));
        assertNull(scrubber.execute(event429, hint), "RateLimitExceededException should be dropped");

        // 409
        SentryEvent event409 = new SentryEvent(new IllegalPaymentStateException("PAID cannot transition to CANCELLED"));
        assertNull(scrubber.execute(event409, hint), "IllegalPaymentStateException should be dropped");

        // 401
        SentryEvent event401 = new SentryEvent(new UnauthorizedException("Invalid token"));
        assertNull(scrubber.execute(event401, hint), "UnauthorizedException should be dropped");

        // Cross-tenant access
        SentryEvent eventTenant = new SentryEvent(new TenantAccessException("School 3 attempted access to School 4"));
        assertNull(scrubber.execute(eventTenant, hint), "TenantAccessException should be dropped");
    }

    @Test
    @DisplayName("Should process unexpected 5xx exception, scrub content and enforce whitelisted tags")
    void testProcessUnexpectedExceptionWithScrubbingAndTags() {
        MDC.put("requestId", "req-12345-abcde");
        MDC.put("schoolId", "3");
        MDC.put("role", "SCHOOL_ADMIN");

        String sensitivePhone = "0911000003";
        Exception unexpectedException = new RuntimeException("Database deadlock for student phone " + sensitivePhone);

        SentryEvent event = new SentryEvent();
        event.setThrowable(unexpectedException);

        Message message = new Message();
        message.setFormatted("Crash occurred for parent phone " + sensitivePhone);
        event.setMessage(message);

        SentryException sentryException = new SentryException();
        sentryException.setValue("NullPointer occurred for " + sensitivePhone);
        event.setExceptions(List.of(sentryException));

        User user = new User();
        user.setEmail("admin@school.com");
        user.setUsername("0911000003");
        event.setUser(user);

        Request request = new Request();
        request.setData("{\"pin\":\"9988\", \"studentName\":\"Sara Tadesse\"}");
        Map<String, String> headers = new HashMap<>();
        headers.put("Authorization", "Bearer eyJhbGciOi...");
        headers.put("Cookie", "schoolpay_refresh_token=xyz123");
        headers.put("X-Custom", "safe-value");
        request.setHeaders(headers);
        request.setQueryString("phone=" + sensitivePhone + "&token=eyJ...");
        event.setRequest(request);

        Map<String, String> tags = new HashMap<>();
        tags.put("forbiddenTagPhone", sensitivePhone);
        tags.put("release", "1.0.0");
        event.setTags(tags);

        SentryEvent result = scrubber.execute(event, new Hint());

        assertNotNull(result, "Unexpected 500 error must be reported to Sentry");

        // Verify message scrubbed
        assertFalse(result.getMessage().getFormatted().contains(sensitivePhone));
        assertTrue(result.getMessage().getFormatted().contains("[PHONE_REDACTED]"));

        // Verify exception scrubbed
        assertFalse(result.getExceptions().get(0).getValue().contains(sensitivePhone));
        assertTrue(result.getExceptions().get(0).getValue().contains("[PHONE_REDACTED]"));

        // Verify user PII completely dropped
        assertNull(result.getUser(), "User object must be purged to protect PII");

        // Verify request body dropped and headers scrubbed
        assertNull(result.getRequest().getData(), "Request body must be dropped");
        assertFalse(result.getRequest().getHeaders().containsKey("Authorization"));
        assertFalse(result.getRequest().getHeaders().containsKey("Cookie"));
        assertEquals("safe-value", result.getRequest().getHeaders().get("X-Custom"));
        assertFalse(result.getRequest().getQueryString().contains(sensitivePhone));

        // Verify tags whitelisted
        assertFalse(result.getTags().containsKey("forbiddenTagPhone"), "Unwhitelisted tag must be removed");
        assertEquals("req-12345-abcde", result.getTags().get("requestId"));
        assertEquals("3", result.getTags().get("schoolId"));
        assertEquals("SCHOOL_ADMIN", result.getTags().get("role"));
        assertEquals("1.0.0", result.getTags().get("release"));
    }
}
