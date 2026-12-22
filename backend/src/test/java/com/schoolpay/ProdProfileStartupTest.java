package com.schoolpay;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ProdProfileStartupTest {

    @Test
    @DisplayName("App fails to start in prod profile with a placeholder JWT_SECRET")
    void testAppFailsToStartInProdWithPlaceholderJwtSecret() {
        Exception exception = assertThrows(Exception.class, () -> {
            ConfigurableApplicationContext ctx = new SpringApplicationBuilder(SchoolpayApplication.class)
                    .profiles("prod")
                    .properties(
                            "STAFF_MFA_KEY="+java.util.Base64.getEncoder().encodeToString(new byte[32]),
                            "spring.datasource.url=" + AbstractPostgresIT.getJdbcUrl(),
                            "spring.datasource.driver-class-name=org.postgresql.Driver",
                            "spring.datasource.username=" + AbstractPostgresIT.getUsername(),
                            "spring.datasource.password=" + AbstractPostgresIT.getPassword(),
                            "spring.jpa.hibernate.ddl-auto=validate",
                            "spring.flyway.enabled=true",
                            "jwt.secret=CHANGE_ME_GENERATE_WITH_openssl_rand_base64_64_padding_to_64_characters",
                            "app.cookie.secure=true",
                            "payment.telebirr.sandbox-mode=false",
                            "payment.telebirr.cbe-sandbox-mode=false",
                            "sms.africastalking.sandbox-mode=false",
                            "app.seed-test-data=false",
                            "server.port=0"
                    )
                    .run();
            ctx.close();
        });

        // Check that the exception message or its root cause contains the validator message
        Throwable rootCause = exception;
        while (rootCause.getCause() != null && rootCause.getCause() != rootCause) {
            rootCause = rootCause.getCause();
        }

        assertTrue(
                rootCause.getMessage().contains("JWT_SECRET is shorter than 64 characters or equals a known placeholder")
                        || exception.getMessage().contains("Production configuration validation failed"),
                "Expected validation failure due to placeholder JWT_SECRET, but got: " + rootCause.getMessage()
        );
    }
}
