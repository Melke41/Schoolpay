package com.schoolpay.config;

import jakarta.annotation.PostConstruct;
import lombok.Getter;
import lombok.Setter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Component
@Getter
@Setter
public class ProductionConfigValidator {

    private static final Logger log = LoggerFactory.getLogger(ProductionConfigValidator.class);

    private static final Set<String> KNOWN_PLACEHOLDERS = Set.of(
            "schoolpay_production_jwt_secret_key_that_is_at_least_64_characters_long_hs256",
            "test_jwt_secret_key_that_is_at_least_64_characters_long_for_hs256",
            "your_jwt_secret_key_minimum_64_characters",
            "generate_a_64_char_secret_key_here"
    );

    @Value("${jwt.secret:}")
    private String jwtSecret;

    @Value("${spring.datasource.password:}")
    private String dbPassword;

    @Value("${app.cookie.secure:false}")
    private boolean cookieSecure;

    @Value("${app.cookie.same-site:Lax}")
    private String cookieSameSite = "Lax";

    @Value("${app.cors.allowed-origins:}")
    private String corsAllowedOrigins = "";

    @Value("${payment.telebirr.sandbox-mode:false}")
    private boolean telebirrSandbox;

    @Value("${payment.telebirr.cbe-sandbox-mode:false}")
    private boolean cbeSandbox;

    @Value("${payment.chapa.enabled:true}")
    private boolean chapaEnabled = true;

    @Value("${payment.chapa.sandbox-mode:false}")
    private boolean chapaSandbox;

    @Value("${payment.chapa.secret-key:}")
    private String chapaSecretKey = "";

    @Value("${payment.chapa.webhook-secret:}")
    private String chapaWebhookSecret = "";

    @Value("${sms.africastalking.sandbox-mode:false}")
    private boolean atSandbox;

    @Value("${app.seed-test-data:false}")
    private boolean seedTestData;

    @Value("${spring.jpa.hibernate.ddl-auto:validate}")
    private String ddlAuto;

    @Autowired(required = false)
    private Environment environment;

    private Boolean forceProdProfile = null;

    @PostConstruct
    public void validateOnStartup() {
        validate();
    }

    public List<String> validate() {
        boolean isProd = isProdActive();
        List<String> violations = getViolations();

        if (isProd) {
            if (!violations.isEmpty()) {
                String errorMessage = "Production configuration validation failed with " + violations.size()
                        + " violation(s):\n - " + String.join("\n - ", violations);
                log.error("CRITICAL PRODUCTION CONFIGURATION ERROR:\n{}", errorMessage);
                throw new IllegalStateException(errorMessage);
            }
            logProductionCookieAndCorsAdvisories();
            log.info("Production configuration validation passed: All production security and environment checks satisfied.");
        } else {
            for (String violation : violations) {
                log.warn("Non-production configuration notice (dev/test): {}", violation);
            }
        }

        return violations;
    }

    private void logProductionCookieAndCorsAdvisories() {
        String normalizedSameSite = cookieSameSite != null ? cookieSameSite.trim() : "Lax";
        if ("Lax".equalsIgnoreCase(normalizedSameSite)) {
            if (corsAllowedOrigins != null && corsAllowedOrigins.toLowerCase(Locale.ROOT).contains(".vercel.app")) {
                log.warn("COOKIE_SAME_SITE=Lax with a *.vercel.app frontend origin: browsers treat vercel.app -> api.schoolpay.et (or onrender.com) as cross-site and will NOT send the refresh cookie on POST /api/auth/refresh. Serve the frontend on https://schoolpay.et (same-site) OR set COOKIE_SAME_SITE=None with COOKIE_SECURE=true.");
            } else {
                log.info("COOKIE_SAME_SITE=Lax active: works for same-site subdomains (https://schoolpay.et -> https://api.schoolpay.et); cross-site frontends (e.g., vercel.app -> api.schoolpay.et) require COOKIE_SAME_SITE=None + COOKIE_SECURE=true.");
            }
        }
        if (corsAllowedOrigins != null && !corsAllowedOrigins.isBlank()) {
            for (String rawOrigin : corsAllowedOrigins.split(",")) {
                String trimmed = rawOrigin.trim();
                if (!trimmed.isEmpty() && CorsConfig.isLocalDevOrigin(trimmed)) {
                    log.warn("APP_CORS_ALLOWED_ORIGINS contains local dev origin '{}' under 'prod' profile; CorsConfig excludes localhost/127.0.0.1 in production.", trimmed);
                    break;
                }
            }
        }
    }

    public List<String> getViolations() {
        List<String> violations = new ArrayList<>();

        if (isInvalidJwtSecret(jwtSecret)) {
            violations.add("JWT_SECRET is shorter than 64 characters or equals a known placeholder");
        }
        if (dbPassword == null || dbPassword.trim().isEmpty()) {
            violations.add("DB_PASSWORD is empty");
        }
        if (!cookieSecure) {
            violations.add("COOKIE_SECURE (app.cookie.secure) is not true");
        }
        if (cookieSameSite != null && !cookieSameSite.isBlank()) {
            String normalizedSameSite = cookieSameSite.trim();
            if (!"Lax".equalsIgnoreCase(normalizedSameSite)
                    && !"Strict".equalsIgnoreCase(normalizedSameSite)
                    && !"None".equalsIgnoreCase(normalizedSameSite)) {
                violations.add("COOKIE_SAME_SITE (app.cookie.same-site) must be 'Lax', 'Strict', or 'None' (was '" + cookieSameSite + "')");
            } else if ("None".equalsIgnoreCase(normalizedSameSite) && !cookieSecure) {
                violations.add("COOKIE_SAME_SITE=None requires COOKIE_SECURE (app.cookie.secure) to be true");
            }
        }
        if (corsAllowedOrigins != null && !corsAllowedOrigins.isBlank()) {
            for (String rawOrigin : corsAllowedOrigins.split(",")) {
                String origin = rawOrigin.trim();
                if (!origin.isEmpty() && CorsConfig.isOverlyBroadWildcard(origin)) {
                    violations.add("APP_CORS_ALLOWED_ORIGINS contains overly broad wildcard '" + origin + "' with allowCredentials=true");
                }
            }
        }
        if (telebirrSandbox) {
            violations.add("TELEBIRR_SANDBOX (payment.telebirr.sandbox-mode) is true");
        }
        if (cbeSandbox) {
            violations.add("CBE_SANDBOX (payment.telebirr.cbe-sandbox-mode) is true");
        }
        if (chapaSandbox) {
            violations.add("CHAPA_SANDBOX (payment.chapa.sandbox-mode) is true");
        }
        if (chapaEnabled) {
            if (isMissingOrPlaceholder(chapaSecretKey)) {
                violations.add("CHAPA_SECRET_KEY (payment.chapa.secret-key) is missing or a placeholder");
            }
            if (isMissingOrPlaceholder(chapaWebhookSecret)) {
                violations.add("CHAPA_WEBHOOK_SECRET (payment.chapa.webhook-secret) is missing or a placeholder");
            }
        }
        if (atSandbox) {
            violations.add("AT_SANDBOX (sms.africastalking.sandbox-mode) is true");
        }
        if (seedTestData) {
            violations.add("app.seed-test-data is true");
        }
        if (ddlAuto == null || (!"validate".equalsIgnoreCase(ddlAuto.trim()) && !"none".equalsIgnoreCase(ddlAuto.trim()))) {
            violations.add("spring.jpa.hibernate.ddl-auto must be 'validate' or 'none' in production (was '" + ddlAuto + "')");
        }

        return violations;
    }

    public boolean isInvalidJwtSecret(String secret) {
        if (secret == null || secret.trim().length() < 64) {
            return true;
        }
        String normalized = secret.trim().toLowerCase(Locale.ROOT);
        if (normalized.contains("change_me")
                || normalized.contains("generate")
                || normalized.contains("your_")
                || normalized.contains("your-")
                || normalized.contains("yourproject")
                || normalized.contains("placeholder")) {
            return true;
        }
        return KNOWN_PLACEHOLDERS.contains(normalized);
    }

    private boolean isMissingOrPlaceholder(String value) {
        if (value == null || value.isBlank()) {
            return true;
        }
        String lower = value.trim().toLowerCase(Locale.ROOT);
        return lower.contains("change_me")
                || lower.contains("placeholder")
                || lower.contains("your_")
                || lower.contains("replace_me")
                || lower.startsWith("mock");
    }

    public boolean isProdActive() {
        if (forceProdProfile != null) {
            return forceProdProfile;
        }
        return environment != null && environment.acceptsProfiles(Profiles.of("prod"));
    }
}
