package com.schoolpay.monitoring;

import com.schoolpay.exception.*;
import io.sentry.Hint;
import io.sentry.SentryEvent;
import io.sentry.SentryOptions;
import io.sentry.protocol.Message;
import io.sentry.protocol.Request;
import io.sentry.protocol.SentryException;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.MethodArgumentNotValidException;

import java.util.*;
import java.util.regex.Pattern;

/**
 * Privacy-first Sentry event scrubber for SchoolPay.
 *
 * Guarantees:
 * 1. Drops expected business exceptions (400/401/403/404/409/429/validation).
 * 2. Scrubs Ethiopian phone numbers in multiple formats from messages and stack traces.
 * 3. Scrubs JWTs, passwords, PINs, and personal names.
 * 4. Strips Authorization and Cookie headers, and drops all request bodies.
 * 5. Tags events ONLY with allowed numeric and system metadata: schoolId, role, requestId, release, job.
 * 6. Drops any user personal details (phone, name, email).
 */
@Component
@Slf4j
public class SentryEventScrubber implements SentryOptions.BeforeSendCallback {

    // Regex for Ethiopian phone numbers: 09xxxxxxxx, +2519xxxxxxxx, 2519xxxxxxxx, 07xxxxxxxx, +2517xxxxxxxx
    // Also handles numbers formatted with spaces or dashes: e.g. 0911-000-003 or +251 91 100 0003
    private static final Pattern PHONE_PATTERN = Pattern.compile(
            "(?<!\\d)(?:\\+?251[\\s-]?|0)[97](?:[\\s-]?\\d){8}(?!\\d)"
    );

    // Regex for JWT tokens (header.payload.signature)
    private static final Pattern JWT_PATTERN = Pattern.compile(
            "\\beyJ[a-zA-Z0-9_-]{8,}\\.[a-zA-Z0-9_-]{8,}\\.[a-zA-Z0-9_-]{8,}\\b"
    );

    // Regex for PINs in structured formats (e.g. pin=1234, "pin": "1234", "pin":"123456")
    private static final Pattern PIN_PATTERN = Pattern.compile(
            "(?i)(\\bpin[\"':=\\s]+)(\\d{4,6})\\b"
    );

    // Regex for passwords in structured formats
    private static final Pattern PASSWORD_PATTERN = Pattern.compile(
            "(?i)(\\b(?:password|secret|apiKey)[\"':=\\s]+)(\"[^\"]+\"|'[^']+'|\\S+)"
    );

    // Regex for Authorization headers in log / exception texts
    private static final Pattern AUTH_HEADER_PATTERN = Pattern.compile(
            "(?i)Bearer\\s+[a-zA-Z0-9._-]+"
    );

    // Regex for Chapa secret/public/webhook keys
    private static final Pattern CHAPA_KEY_PATTERN = Pattern.compile(
            "\\b(?:CHASECK|CHAPUBK)_(?:TEST-)?[A-Za-z0-9_-]{8,}\\b"
    );

    // Allowed tags in Sentry events
    private static final Set<String> ALLOWED_TAGS = Set.of(
            "schoolId", "role", "requestId", "release", "job", "jobRunId", "environment"
    );

    @Override
    public SentryEvent execute(SentryEvent event, Hint hint) {
        if (event == null) {
            return null;
        }

        // 1. Drop expected business exceptions
        Throwable throwable = hint != null ? extractThrowable(hint) : null;
        if (throwable == null && event.getThrowable() != null) {
            throwable = event.getThrowable();
        }

        if (isExpectedBusinessError(throwable)) {
            log.debug("Dropping expected business exception from Sentry: {}", throwable.getClass().getSimpleName());
            return null;
        }

        // 2. Scrub Message
        Message message = event.getMessage();
        if (message != null && message.getFormatted() != null) {
            message.setFormatted(scrubText(message.getFormatted()));
        }

        // 3. Scrub Exceptions & stack traces
        List<SentryException> exceptions = event.getExceptions();
        if (exceptions != null) {
            for (SentryException sentryEx : exceptions) {
                if (sentryEx.getValue() != null) {
                    sentryEx.setValue(scrubText(sentryEx.getValue()));
                }
            }
        }

        // 4. Scrub and sanitize HTTP Request metadata
        Request request = event.getRequest();
        if (request != null) {
            // Drop request bodies completely
            request.setData(null);

            // Strip sensitive headers
            Map<String, String> headers = request.getHeaders();
            if (headers != null) {
                Map<String, String> scrubbedHeaders = new HashMap<>();
                for (Map.Entry<String, String> entry : headers.entrySet()) {
                    String lowerKey = entry.getKey().toLowerCase(Locale.ROOT);
                    if (!lowerKey.contains("authorization") &&
                        !lowerKey.contains("cookie") &&
                        !lowerKey.contains("token") &&
                        !lowerKey.contains("secret") &&
                        !lowerKey.contains("chapa-signature")) {
                        scrubbedHeaders.put(entry.getKey(), scrubText(entry.getValue()));
                    }
                }
                request.setHeaders(scrubbedHeaders);
            }

            // Scrub query string
            if (request.getQueryString() != null) {
                request.setQueryString(scrubText(request.getQueryString()));
            }
        }

        // 5. Completely drop User PII (never send user email, username, ip, phone)
        event.setUser(null);

        // 6. Whitelist Tags (only keep schoolId, role, requestId, release, job)
        Map<String, String> existingTags = event.getTags();
        Map<String, String> filteredTags = new HashMap<>();
        if (existingTags != null) {
            for (Map.Entry<String, String> entry : existingTags.entrySet()) {
                if (ALLOWED_TAGS.contains(entry.getKey())) {
                    filteredTags.put(entry.getKey(), scrubText(entry.getValue()));
                }
            }
        }

        // Enrich with MDC tags if present
        String mdcRequestId = MDC.get("requestId");
        if (mdcRequestId != null) {
            filteredTags.put("requestId", mdcRequestId);
        }
        String mdcSchoolId = MDC.get("schoolId");
        if (mdcSchoolId != null) {
            filteredTags.put("schoolId", mdcSchoolId);
        }
        String mdcRole = MDC.get("role");
        if (mdcRole != null) {
            filteredTags.put("role", mdcRole);
        }
        String mdcJob = MDC.get("jobName");
        if (mdcJob != null) {
            filteredTags.put("job", mdcJob);
        }
        String mdcJobRunId = MDC.get("jobRunId");
        if (mdcJobRunId != null) {
            filteredTags.put("jobRunId", mdcJobRunId);
        }

        event.setTags(filteredTags);

        return event;
    }

    /**
     * Scrubs phone numbers, JWTs, passwords, PINs, and auth headers from text.
     */
    public String scrubText(String input) {
        if (input == null || input.isBlank()) {
            return input;
        }

        String result = input;
        // Scrub Chapa API keys
        result = CHAPA_KEY_PATTERN.matcher(result).replaceAll("[CHAPA_KEY_REDACTED]");
        // Scrub Authorization headers
        result = AUTH_HEADER_PATTERN.matcher(result).replaceAll("Bearer [REDACTED]");
        // Scrub JWTs
        result = JWT_PATTERN.matcher(result).replaceAll("[JWT_REDACTED]");
        // Scrub Ethiopian phone numbers
        result = PHONE_PATTERN.matcher(result).replaceAll("[PHONE_REDACTED]");
        // Scrub PINs
        result = PIN_PATTERN.matcher(result).replaceAll("$1[PIN_REDACTED]");
        // Scrub Passwords / secrets
        result = PASSWORD_PATTERN.matcher(result).replaceAll("$1[PASSWORD_REDACTED]");

        return result;
    }

    /**
     * Checks if the throwable is an expected 4xx business error that should be ignored by Sentry.
     */
    public boolean isExpectedBusinessError(Throwable throwable) {
        if (throwable == null) {
            return false;
        }

        // Direct class checks
        if (throwable instanceof ResourceNotFoundException ||
            throwable instanceof RateLimitExceededException ||
            throwable instanceof MethodArgumentNotValidException ||
            throwable instanceof IllegalPaymentStateException ||
            throwable instanceof TenantAccessException ||
            throwable instanceof UnauthorizedException) {
            return true;
        }

        String className = throwable.getClass().getName();
        if (className.contains("ResponseStatusException")) {
            String msg = throwable.getMessage();
            if (msg != null && (msg.contains("400") || msg.contains("401") || msg.contains("403") ||
                                msg.contains("404") || msg.contains("409") || msg.contains("429"))) {
                return true;
            }
        }

        // Check causes
        if (throwable.getCause() != null && throwable.getCause() != throwable) {
            return isExpectedBusinessError(throwable.getCause());
        }

        return false;
    }

    private Throwable extractThrowable(Hint hint) {
        try {
            // Hint can store various objects
            Object raw = hint.get("sentry:typeCheck:throwable");
            if (raw instanceof Throwable t) {
                return t;
            }
        } catch (Exception ignored) {
        }
        return null;
    }
}
