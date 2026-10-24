package com.schoolpay;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.flywaydb.core.api.MigrationInfoService;
import org.flywaydb.core.api.MigrationState;
import org.flywaydb.core.api.output.MigrateResult;
import org.hibernate.SessionFactory;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import jakarta.persistence.EntityManagerFactory;
import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

public class SchemaMigrationTest extends AbstractPostgresIT {

    @Autowired
    private Flyway flyway;

    @Autowired
    private EntityManagerFactory entityManagerFactory;

    @Test
    @DisplayName("a) Flyway migrates an empty DB with zero errors")
    void testFlywayMigratesEmptyDbWithZeroErrors() {
        assertNotNull(flyway, "Flyway bean should be initialized and injected");
        MigrationInfoService infoService = flyway.info();
        MigrationInfo[] appliedMigrations = infoService.applied();

        assertTrue(appliedMigrations.length >= 7, "Expected at least 7 migrations (V1 to V7) to be applied");
        for (MigrationInfo info : appliedMigrations) {
            assertEquals(MigrationState.SUCCESS, info.getState(),
                    "Migration " + info.getScript() + " should have state SUCCESS");
        }

        List<String> scripts = Arrays.stream(appliedMigrations).map(MigrationInfo::getScript).toList();
        assertTrue(scripts.stream().anyMatch(s -> s.contains("V1__baseline_schema.sql")), "V1 baseline schema must be applied");
        assertTrue(scripts.stream().anyMatch(s -> s.contains("V2__performance_indexes.sql")), "V2 performance indexes must be applied");
        assertTrue(scripts.stream().anyMatch(s -> s.contains("V3__constraints_hardening.sql")), "V3 constraints hardening must be applied");
        assertTrue(scripts.stream().anyMatch(s -> s.contains("V4__payment_hardening_and_state_machine.sql")), "V4 payment hardening must be applied");
        assertTrue(scripts.stream().anyMatch(s -> s.contains("V5__row_level_security.sql")), "V5 RLS must be applied");
        assertTrue(scripts.stream().anyMatch(s -> s.contains("V6__student_charges_ledger.sql")), "V6 student charges ledger must be applied");
        assertTrue(scripts.stream().anyMatch(s -> s.contains("V7__partial_payments_discounts_and_siblings.sql")), "V7 partial payments, discounts and siblings must be applied");
    }

    @Test
    @DisplayName("b) Hibernate validate passes against the migrated schema (catches entity/migration drift)")
    void testHibernateValidatePassesAgainstMigratedSchema() {
        assertNotNull(entityManagerFactory, "EntityManagerFactory must be instantiated");
        assertTrue(entityManagerFactory.isOpen(), "EntityManagerFactory must be open and operational");
        SessionFactory sessionFactory = entityManagerFactory.unwrap(SessionFactory.class);
        assertNotNull(sessionFactory, "Hibernate SessionFactory must be valid and operational");
    }

    @Test
    @DisplayName("c) Running migrate twice is a no-op")
    void testRunningMigrateTwiceIsNoOp() {
        MigrateResult result = flyway.migrate();
        assertEquals(0, result.migrationsExecuted, "Second migration run should execute 0 migrations (no-op)");
    }
}
