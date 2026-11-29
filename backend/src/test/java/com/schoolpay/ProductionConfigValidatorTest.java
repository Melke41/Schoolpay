package com.schoolpay;

import com.schoolpay.config.ProductionConfigValidator;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ProductionConfigValidatorTest {

    private ProductionConfigValidator validator;

    private static final String VALID_64_CHAR_SECRET =
            "a_very_secure_and_random_production_secret_key_exceeding_sixty_four_characters_easily_1234567890";

    @BeforeEach
    void setUp() {
        validator = new ProductionConfigValidator();
        validator.setForceProdProfile(true);

        // Default to a completely valid production configuration
        validator.setJwtSecret(VALID_64_CHAR_SECRET);
        validator.setDbPassword("StrongProductionDbPassword123!");
        validator.setCookieSecure(true);
        validator.setTelebirrSandbox(false);
        validator.setCbeSandbox(false);
        validator.setChapaEnabled(true);
        validator.setChapaSandbox(false);
        validator.setChapaSecretKey("CHASECK_TEST-valid-production-secret-key");
        validator.setChapaWebhookSecret("valid-chapa-webhook-secret-key-prod");
        validator.setAtSandbox(false);
        validator.setSeedTestData(false);
        validator.setDdlAuto("validate");
    }

    @Test
    @DisplayName("Valid production configuration passes validation")
    void testValidProductionConfigPasses() {
        assertDoesNotThrow(() -> validator.validate());
        assertTrue(validator.getViolations().isEmpty());
    }

    @Test
    @DisplayName("JWT_SECRET shorter than 64 characters fails in prod")
    void testJwtSecretTooShortFailsInProd() {
        validator.setJwtSecret("short_secret_under_64_chars");

        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> validator.validate());
        assertTrue(ex.getMessage().contains("JWT_SECRET is shorter than 64 characters or equals a known placeholder"));
    }

    @Test
    @DisplayName("JWT_SECRET with null or empty value fails in prod")
    void testJwtSecretNullOrEmptyFailsInProd() {
        validator.setJwtSecret("");
        assertThrows(IllegalStateException.class, () -> validator.validate());

        validator.setJwtSecret(null);
        assertThrows(IllegalStateException.class, () -> validator.validate());
    }

    @Test
    @DisplayName("JWT_SECRET containing placeholder 'CHANGE_ME' fails in prod")
    void testJwtSecretChangeMePlaceholderFailsInProd() {
        validator.setJwtSecret("CHANGE_ME_GENERATE_WITH_openssl_rand_base64_64_padding_to_reach_64_chars_length");

        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> validator.validate());
        assertTrue(ex.getMessage().contains("JWT_SECRET is shorter than 64 characters or equals a known placeholder"));
    }

    @Test
    @DisplayName("JWT_SECRET equal to legacy known default secret fails in prod")
    void testJwtSecretKnownLegacyDefaultFailsInProd() {
        validator.setJwtSecret("schoolpay_production_jwt_secret_key_that_is_at_least_64_characters_long_hs256");

        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> validator.validate());
        assertTrue(ex.getMessage().contains("JWT_SECRET is shorter than 64 characters or equals a known placeholder"));
    }

    @Test
    @DisplayName("DB_PASSWORD empty or blank fails in prod")
    void testDbPasswordEmptyFailsInProd() {
        validator.setDbPassword("");
        IllegalStateException ex1 = assertThrows(IllegalStateException.class, () -> validator.validate());
        assertTrue(ex1.getMessage().contains("DB_PASSWORD is empty"));

        validator.setDbPassword("   ");
        IllegalStateException ex2 = assertThrows(IllegalStateException.class, () -> validator.validate());
        assertTrue(ex2.getMessage().contains("DB_PASSWORD is empty"));

        validator.setDbPassword(null);
        IllegalStateException ex3 = assertThrows(IllegalStateException.class, () -> validator.validate());
        assertTrue(ex3.getMessage().contains("DB_PASSWORD is empty"));
    }

    @Test
    @DisplayName("COOKIE_SECURE false fails in prod")
    void testCookieSecureFalseFailsInProd() {
        validator.setCookieSecure(false);

        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> validator.validate());
        assertTrue(ex.getMessage().contains("COOKIE_SECURE (app.cookie.secure) is not true"));
    }

    @Test
    @DisplayName("TELEBIRR_SANDBOX true fails in prod")
    void testTelebirrSandboxTrueFailsInProd() {
        validator.setTelebirrSandbox(true);

        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> validator.validate());
        assertTrue(ex.getMessage().contains("TELEBIRR_SANDBOX (payment.telebirr.sandbox-mode) is true"));
    }

    @Test
    @DisplayName("CBE_SANDBOX true fails in prod")
    void testCbeSandboxTrueFailsInProd() {
        validator.setCbeSandbox(true);

        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> validator.validate());
        assertTrue(ex.getMessage().contains("CBE_SANDBOX (payment.telebirr.cbe-sandbox-mode) is true"));
    }

    @Test
    @DisplayName("AT_SANDBOX true fails in prod")
    void testAtSandboxTrueFailsInProd() {
        validator.setAtSandbox(true);

        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> validator.validate());
        assertTrue(ex.getMessage().contains("AT_SANDBOX (sms.africastalking.sandbox-mode) is true"));
    }

    @Test
    @DisplayName("app.seed-test-data true fails in prod")
    void testSeedTestDataTrueFailsInProd() {
        validator.setSeedTestData(true);

        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> validator.validate());
        assertTrue(ex.getMessage().contains("app.seed-test-data is true"));
    }

    @Test
    @DisplayName("spring.jpa.hibernate.ddl-auto other than 'validate' or 'none' fails in prod")
    void testDdlAutoInvalidInProdFails() {
        validator.setDdlAuto("update");
        IllegalStateException ex1 = assertThrows(IllegalStateException.class, () -> validator.validate());
        assertTrue(ex1.getMessage().contains("spring.jpa.hibernate.ddl-auto must be 'validate' or 'none'"));

        validator.setDdlAuto("create");
        assertThrows(IllegalStateException.class, () -> validator.validate());

        validator.setDdlAuto("create-drop");
        assertThrows(IllegalStateException.class, () -> validator.validate());

        validator.setDdlAuto(null);
        assertThrows(IllegalStateException.class, () -> validator.validate());
    }

    @Test
    @DisplayName("spring.jpa.hibernate.ddl-auto 'none' passes in prod")
    void testDdlAutoNonePassesInProd() {
        validator.setDdlAuto("none");
        assertDoesNotThrow(() -> validator.validate());
    }

    @Test
    @DisplayName("Multiple violations are accumulated and reported together in prod")
    void testMultipleViolationsAccumulatedInProd() {
        validator.setJwtSecret("short");
        validator.setDbPassword("");
        validator.setCookieSecure(false);
        validator.setTelebirrSandbox(true);
        validator.setCbeSandbox(true);
        validator.setAtSandbox(true);
        validator.setSeedTestData(true);
        validator.setDdlAuto("update");

        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> validator.validate());
        assertTrue(ex.getMessage().contains("violation(s)"));
        assertEquals(8, validator.getViolations().size());
    }

    @Test
    @DisplayName("In dev/test profile, violations only log warnings and do NOT throw exception")
    void testDevProfileOnlyLogsWarningsAndDoesNotThrow() {
        validator.setForceProdProfile(false);

        validator.setJwtSecret("short");
        validator.setDbPassword("");
        validator.setCookieSecure(false);
        validator.setTelebirrSandbox(true);
        validator.setCbeSandbox(true);
        validator.setAtSandbox(true);
        validator.setSeedTestData(true);
        validator.setDdlAuto("update");

        assertDoesNotThrow(() -> {
            List<String> violations = validator.validate();
            assertEquals(8, violations.size());
        });
    }

    @Test
    @DisplayName("CHAPA_SANDBOX true or missing/placeholder Chapa keys fail in prod when Chapa is enabled")
    void testChapaMissingOrPlaceholderKeysFailInProd() {
        validator.setChapaSandbox(true);
        IllegalStateException exSandbox = assertThrows(IllegalStateException.class, () -> validator.validate());
        assertTrue(exSandbox.getMessage().contains("CHAPA_SANDBOX"));

        validator.setChapaSandbox(false);
        validator.setChapaSecretKey("CHANGE_ME_CHAPA_SECRET_KEY");
        validator.setChapaWebhookSecret("");
        IllegalStateException exKeys = assertThrows(IllegalStateException.class, () -> validator.validate());
        assertTrue(exKeys.getMessage().contains("CHAPA_SECRET_KEY"));
        assertTrue(exKeys.getMessage().contains("CHAPA_WEBHOOK_SECRET"));
    }

    @Test
    @DisplayName("When Chapa is disabled in prod, missing Chapa keys do not fail startup")
    void testChapaDisabledAllowsBlankKeysInProd() {
        validator.setChapaEnabled(false);
        validator.setChapaSandbox(false);
        validator.setChapaSecretKey("");
        validator.setChapaWebhookSecret("");
        assertDoesNotThrow(() -> validator.validate());
    }

    @Test
    @DisplayName("Invalid COOKIE_SAME_SITE value fails in prod")
    void testInvalidCookieSameSiteFailsInProd() {
        validator.setCookieSameSite("InvalidValue");
        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> validator.validate());
        assertTrue(ex.getMessage().contains("COOKIE_SAME_SITE"));
    }

    @Test
    @DisplayName("COOKIE_SAME_SITE=None with COOKIE_SECURE=false fails in prod")
    void testCookieSameSiteNoneWithoutSecureFailsInProd() {
        validator.setCookieSameSite("None");
        validator.setCookieSecure(false);
        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> validator.validate());
        assertTrue(ex.getMessage().contains("COOKIE_SAME_SITE=None requires COOKIE_SECURE"));
    }

    @Test
    @DisplayName("COOKIE_SAME_SITE=None with COOKIE_SECURE=true passes in prod")
    void testCookieSameSiteNoneWithSecurePassesInProd() {
        validator.setCookieSameSite("None");
        validator.setCookieSecure(true);
        assertDoesNotThrow(() -> validator.validate());
    }

    @Test
    @DisplayName("Overly broad CORS wildcard fails in prod while explicit origin passes")
    void testCorsWildcardFailsAndExplicitOriginPassesInProd() {
        validator.setCorsAllowedOrigins("https://schoolpay.et,https://admin.schoolpay.et");
        assertDoesNotThrow(() -> validator.validate());

        validator.setCorsAllowedOrigins("https://*.vercel.app");
        IllegalStateException wildcardEx = assertThrows(IllegalStateException.class, () -> validator.validate());
        assertTrue(wildcardEx.getMessage().contains("APP_CORS_ALLOWED_ORIGINS contains overly broad wildcard"));

        validator.setCorsAllowedOrigins("*");
        IllegalStateException starEx = assertThrows(IllegalStateException.class, () -> validator.validate());
        assertTrue(starEx.getMessage().contains("APP_CORS_ALLOWED_ORIGINS contains overly broad wildcard"));
    }
}
