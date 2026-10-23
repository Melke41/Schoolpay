package com.schoolpay;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.IOException;

/**
 * Shared base class for integration tests running against real PostgreSQL 16 binaries
 * managed by Embedded PostgreSQL (NO Docker required).
 *
 * Starts a single static PostgreSQL instance per test JVM execution and reuses it across
 * all integration test classes for fast, deterministic test performance.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
public abstract class AbstractPostgresIT {

    private static final EmbeddedPostgres EMBEDDED_POSTGRES;
    private static final String JDBC_URL;

    static {
        try {
            EMBEDDED_POSTGRES = EmbeddedPostgres.builder().start();
            JDBC_URL = EMBEDDED_POSTGRES.getJdbcUrl("postgres", "postgres");
            Runtime.getRuntime().addShutdownHook(new Thread(() -> {
                try {
                    EMBEDDED_POSTGRES.close();
                } catch (IOException ignored) {
                }
            }));
        } catch (IOException e) {
            throw new ExceptionInInitializerError("Failed to initialize Embedded PostgreSQL 16: " + e.getMessage());
        }
    }

    public static EmbeddedPostgres getEmbeddedPostgres() {
        return EMBEDDED_POSTGRES;
    }

    public static String getJdbcUrl() {
        return JDBC_URL;
    }

    public static String getUsername() {
        return "postgres";
    }

    public static String getPassword() {
        return "postgres";
    }

    @DynamicPropertySource
    static void configurePostgres(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> JDBC_URL);
        registry.add("spring.datasource.username", () -> "postgres");
        registry.add("spring.datasource.password", () -> "postgres");
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        registry.add("spring.jpa.properties.hibernate.dialect", () -> "org.hibernate.dialect.PostgreSQLDialect");
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "validate");
        registry.add("spring.flyway.enabled", () -> "true");
        registry.add("spring.flyway.validate-on-migrate", () -> "true");
        registry.add("jwt.secret", () -> "test_jwt_secret_key_that_is_at_least_64_characters_long_for_hs256");
        registry.add("app.seed-test-data", () -> "false");
    }
}
