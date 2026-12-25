package com.schoolpay;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Security regression guards:
 * 1. Snapshot of all permitAll() endpoints in SecurityConfig.java (fails if a new permitAll is added without review).
 * 2. Sandbox confirm endpoints return 404 when running under the prod profile.
 */
class SecurityRegressionGuardsIT {

    private static final List<String> EXPECTED_PERMIT_ALL_BLOCKS = List.of(
            "HttpMethod.POST, \"/api/auth/login\", \"/api/auth/parent-login\", \"/api/auth/parent-register\", \"/api/auth/refresh\"",
            "HttpMethod.POST, \"/api/register/school\"",
            "\"/api/reference/**\"",
            "HttpMethod.POST, \"/api/payments/webhook/chapa\", \"/api/payments/webhook/telebirr\", \"/api/payments/webhook/cbe\", \"/api/payments/sandbox/confirm/**\", \"/api/payments/sandbox/confirm/chapa/**\", \"/api/payments/sandbox/confirm/cbe/**\", \"/api/admin/subscription/payment/webhook\", \"/api/admin/subscription/payment/sandbox/confirm/**\"",
            "HttpMethod.GET, \"/actuator/health\", \"/actuator/health/readiness\", \"/actuator/health/liveness\"",
            "HttpMethod.GET, \"/api/health\", \"/health\""
    );

    @Test
    @DisplayName("Snapshot: all permitAll() endpoints in SecurityConfig.java match reviewed allowlist")
    void permitAllEndpoints_matchReviewedSnapshot() throws Exception {
        Path securityConfigPath = Path.of("src/main/java/com/schoolpay/config/SecurityConfig.java");
        String source = Files.readString(securityConfigPath);

        Pattern pattern = Pattern.compile("\\.requestMatchers\\(([^)]+)\\)\\.permitAll\\(\\)", Pattern.DOTALL);
        Matcher matcher = pattern.matcher(source);

        List<String> actualBlocks = new java.util.ArrayList<>();
        while (matcher.find()) {
            String normalized = matcher.group(1)
                    .replaceAll("\\s+", " ")
                    .trim();
            actualBlocks.add(normalized);
        }

        assertEquals(
                EXPECTED_PERMIT_ALL_BLOCKS,
                actualBlocks,
                "permitAll() endpoints in SecurityConfig.java changed! Review security impact and update snapshot."
        );
    }

    @Test
    @DisplayName("All sandbox confirm endpoints return 404 under the prod profile")
    void sandboxConfirmEndpoints_return404UnderProdProfile() throws Exception {
        String validJwtSecret = "a_very_secure_and_random_production_secret_key_exceeding_sixty_four_characters_easily_1234567890";

        try (ConfigurableApplicationContext ctx = new SpringApplicationBuilder(SchoolpayApplication.class)
                .profiles("prod")
                .properties(
                        "STAFF_MFA_KEY="+java.util.Base64.getEncoder().encodeToString(new byte[32]),
                        "spring.datasource.url=" + AbstractPostgresIT.getJdbcUrl(),
                        "spring.datasource.driver-class-name=org.postgresql.Driver",
                        "spring.datasource.username=" + AbstractPostgresIT.getUsername(),
                        "spring.datasource.password=" + AbstractPostgresIT.getPassword(),
                        "spring.jpa.hibernate.ddl-auto=validate",
                        "spring.flyway.enabled=true",
                        "JWT_SECRET=" + validJwtSecret,
                        "jwt.secret=" + validJwtSecret,
                        "app.cookie.secure=true",
                        "app.cookie.same-site=Lax",
                        "payment.telebirr.sandbox-mode=false",
                        "payment.telebirr.cbe-sandbox-mode=false",
                        "payment.chapa.sandbox-mode=false",
                        "payment.chapa.secret-key=CHASECK_TEST-prod-guard",
                        "payment.chapa.webhook-secret=chapa-webhook-prod-guard",
                        "sms.africastalking.sandbox-mode=false",
                        "app.seed-test-data=false",
                        "server.port=0"
                )
                .run("--jwt.secret=" + validJwtSecret)) {

            MockMvc prodMvc = MockMvcBuilders
                    .webAppContextSetup((WebApplicationContext) ctx)
                    .apply(springSecurity())
                    .build();

            String[] sandboxEndpoints = {
                    "/api/payments/sandbox/confirm/PROD-GUARD-REF",
                    "/api/payments/sandbox/confirm/chapa/PROD-GUARD-REF",
                    "/api/payments/sandbox/confirm/cbe/PROD-GUARD-REF",
                    "/api/admin/subscription/payment/sandbox/confirm/PROD-GUARD-REF"
            };

            for (String endpoint : sandboxEndpoints) {
                prodMvc.perform(post(endpoint))
                        .andExpect(status().isNotFound());
            }
        }
    }
}
