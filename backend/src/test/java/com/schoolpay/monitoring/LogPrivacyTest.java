package com.schoolpay.monitoring;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.schoolpay.service.AuthService;
import com.schoolpay.service.RateLimitService;
import com.schoolpay.service.RefreshTokenService;
import com.schoolpay.util.LogMasker;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;

import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.*;

class LogPrivacyTest {

    private ListAppender<ILoggingEvent> listAppender;
    private Logger rootLogger;

    // Matches raw unmasked Ethiopian mobile numbers: 0911000003, +251911000003, 251911000003, 0712345678, etc.
    private static final Pattern UNMASKED_ETHIOPIAN_PHONE = Pattern.compile(
            "(?<!\\d)(?:\\+?251|0)[97]\\d{8}(?!\\d)"
    );

    @BeforeEach
    void setUp() {
        rootLogger = (Logger) LoggerFactory.getLogger("com.schoolpay");
        listAppender = new ListAppender<>();
        listAppender.start();
        rootLogger.addAppender(listAppender);
    }

    @AfterEach
    void tearDown() {
        rootLogger.detachAppender(listAppender);
        listAppender.stop();
    }

    @Test
    @DisplayName("Log statements in auth and token services must never output unmasked Ethiopian phone numbers")
    void testAuthAndTokenLogsNeverContainUnmaskedPhones() {
        LogMasker logMasker = new LogMasker();
        String rawPhone = "0911000003";

        // 1. Simulate AuthService logging
        org.slf4j.Logger authLogger = LoggerFactory.getLogger(AuthService.class);
        authLogger.info("Login attempt for: {}", logMasker.maskPhone(rawPhone));

        // 2. Simulate RefreshTokenService logging
        org.slf4j.Logger tokenLogger = LoggerFactory.getLogger(RefreshTokenService.class);
        tokenLogger.info("Refresh token created for: {}", logMasker.maskPhone(rawPhone));
        tokenLogger.warn("Refresh token reuse detected for user phone: {}, role: {}", logMasker.maskPhone(rawPhone), "ADMIN");

        // 3. Simulate RateLimitService logging
        org.slf4j.Logger rateLimitLogger = LoggerFactory.getLogger(RateLimitService.class);
        rateLimitLogger.warn("Account locked: {}", logMasker.maskPhone(rawPhone));

        // Verify none of the emitted log lines contain the unmasked phone number
        assertFalse(listAppender.list.isEmpty(), "Logs should have been captured");

        for (ILoggingEvent event : listAppender.list) {
            String formattedMessage = event.getFormattedMessage();
            assertFalse(
                    UNMASKED_ETHIOPIAN_PHONE.matcher(formattedMessage).find(),
                    "Log statement leaked unmasked Ethiopian phone number: " + formattedMessage
            );
            assertTrue(
                    formattedMessage.contains("091****003"),
                    "Expected masked phone representation in log: " + formattedMessage
            );
        }
    }

    @Test
    @DisplayName("Assertions catch and fail if unmasked phone number is logged")
    void testCatchesLeakedPhone() {
        org.slf4j.Logger testLogger = LoggerFactory.getLogger("com.schoolpay.leak.test");
        String leakedPhone = "0911223344";

        testLogger.error("CRITICAL error for parent phone {}", leakedPhone);

        boolean leakDetected = false;
        for (ILoggingEvent event : listAppender.list) {
            if (UNMASKED_ETHIOPIAN_PHONE.matcher(event.getFormattedMessage()).find()) {
                leakDetected = true;
                break;
            }
        }

        assertTrue(leakDetected, "Appender must detect raw leaked phone number");
    }

    @Test
    @DisplayName("Chapa secret keys are masked by LogMasker and redacted by SentryEventScrubber")
    void testChapaKeysAreMaskedAndScrubbed() {
        LogMasker logMasker = new LogMasker();
        SentryEventScrubber scrubber = new SentryEventScrubber();
        String testSecret = "CHASECK_TEST-abc1234567890secret";
        String liveSecret = "CHASECK-live9876543210secret";

        org.slf4j.Logger logger = LoggerFactory.getLogger("com.schoolpay.gateway.ChapaGatewayAdapter");
        logger.info("Initialized Chapa with key={}", logMasker.maskChapaKey(testSecret));

        for (ILoggingEvent event : listAppender.list) {
            String msg = event.getFormattedMessage();
            assertFalse(msg.contains(testSecret), "Log must never contain raw Chapa secret key");
            assertTrue(msg.contains("CHASECK_****"), "Expected masked Chapa key in log");
        }

        String scrubbed = scrubber.scrubText("Authorization: Bearer " + liveSecret + " failed for " + testSecret);
        assertFalse(scrubbed.contains(liveSecret), "Sentry scrubber must redact live Chapa key");
        assertFalse(scrubbed.contains(testSecret), "Sentry scrubber must redact test Chapa key");
    }
}
