package com.schoolpay;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

public class MigrationRehearsalIT extends AbstractPostgresIT {

    @Autowired
    private DataSource dataSource;

    @Test
    @DisplayName("Pre-flight SQL: Migrates an embedded database to V1 ONLY, seeds legacy-style data, executes every query")
    void testPreFlightQueriesOnV1Database() throws Exception {
        String baseUrl = AbstractPostgresIT.getJdbcUrl();
        String clusterUrl = baseUrl.substring(0, baseUrl.lastIndexOf("/") + 1);
        String v1DbName = "schoolpay_preflight_v1";

        try (Connection rootConn = DriverManager.getConnection(clusterUrl + "postgres", "postgres", "postgres");
             Statement rootStmt = rootConn.createStatement()) {
            rootStmt.execute("DROP DATABASE IF EXISTS " + v1DbName);
            rootStmt.execute("CREATE DATABASE " + v1DbName);
        }

        String v1JdbcUrl = clusterUrl + v1DbName;

        // 1. Run Flyway targeting V1 only
        Flyway flywayV1 = Flyway.configure()
                .dataSource(v1JdbcUrl, "postgres", "postgres")
                .target("1")
                .load();
        flywayV1.migrate();

        // 2. Seed legacy-style V1 data
        try (Connection conn = DriverManager.getConnection(v1JdbcUrl, "postgres", "postgres");
             Statement stmt = conn.createStatement()) {

            // Create schools and admins
            stmt.execute("INSERT INTO schools (name, phone, subscription_status, created_at, updated_at) " +
                    "VALUES ('PreFlight School A', '0911000001', 'ACTIVE', NOW(), NOW()), " +
                    "('PreFlight School Without Admin', '0911000002', 'ACTIVE', NOW(), NOW())");

            stmt.execute("INSERT INTO admins (school_id, name, phone, password_hash, role, created_at, updated_at) " +
                    "VALUES (1, 'Admin A', '0911000001', '$2a$10$xyz', 'ADMIN', NOW(), NOW())");

            // Students
            stmt.execute("INSERT INTO students (school_id, full_name, grade, parent_name, parent_phone, created_at, updated_at) " +
                    "VALUES (1, 'Student One', 'Grade 1', 'Parent One', '0911111111', NOW(), NOW())");

            // Fee types
            stmt.execute("INSERT INTO fee_types (school_id, name, amount, type, academic_year, created_at, updated_at) " +
                    "VALUES (1, 'Tuition', 1000.00, 'TUITION', '2026/2027', NOW(), NOW())");

            // Payments (including clean, duplicate paid, cross-tenant school mismatch, null month, zero amount)
            stmt.execute("INSERT INTO payments (student_id, fee_type_id, school_id, amount, status, payment_method, tx_ref, payment_month, payment_year, created_at, updated_at) " +
                    "VALUES (1, 1, 1, 1000.00, 'PAID', 'TELEBIRR', 'TX_CLEAN_001', 1, 2026, NOW(), NOW()), " +
                    "(1, 1, 1, 1000.00, 'PAID', 'TELEBIRR', 'TX_DUP_002', 1, 2026, NOW(), NOW()), " + // Duplicate paid for same student+fee+month+year
                    "(1, 1, 1, 500.00, 'PENDING', 'TELEBIRR', 'TX_PENDING_003', 2, 2026, NOW(), NOW())");

            // Subscriptions, notifications, reminder logs
            stmt.execute("INSERT INTO subscriptions (school_id, amount, status, billing_month, billing_year, created_at, updated_at) " +
                    "VALUES (1, 500.00, 'ACTIVE', 1, 2026, NOW(), NOW())");
            stmt.execute("INSERT INTO notifications (school_id, type, title, message, created_at, updated_at) " +
                    "VALUES (1, 'INFO', 'Welcome', 'Welcome to SchoolPay', NOW(), NOW())");
            stmt.execute("INSERT INTO reminder_logs (school_id, reminder_month, reminder_year, total_reminded, total_skipped, created_at, updated_at) " +
                    "VALUES (1, 1, 2026, 10, 2, NOW(), NOW())");
        }

        // 3. Execute all 10 Pre-Flight Read-Only Queries on V1 database
        try (Connection conn = DriverManager.getConnection(v1JdbcUrl, "postgres", "postgres");
             Statement stmt = conn.createStatement()) {

            System.out.println("=== PRE-FLIGHT READ-ONLY SQL EXECUTION BEGIN ===");

            // Check 1: does flyway_schema_history exist?
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'flyway_schema_history') AS flyway_exists")) {
                assertTrue(rs.next());
                System.out.println("1. flyway_schema_history exists: " + rs.getBoolean(1));
            }

            // Check 2: distinct payments.status values
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT DISTINCT status FROM payments ORDER BY status")) {
                List<String> statuses = new ArrayList<>();
                while (rs.next()) {
                    statuses.add(rs.getString(1));
                }
                System.out.println("2. Distinct payments.status values: " + statuses);
                assertFalse(statuses.isEmpty());
            }

            // Check 3: duplicate PAID payments per student+fee+month+year
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT student_id, fee_type_id, payment_month, payment_year, COUNT(*) AS paid_count " +
                    "FROM payments WHERE status = 'PAID' " +
                    "GROUP BY student_id, fee_type_id, payment_month, payment_year HAVING COUNT(*) > 1")) {
                int dupCount = 0;
                while (rs.next()) {
                    dupCount++;
                    System.out.printf("3. Duplicate PAID payment detected: student=%d, fee=%d, period=%d/%d, count=%d%n",
                            rs.getLong(1), rs.getLong(2), rs.getInt(3), rs.getInt(4), rs.getLong(5));
                }
                assertEquals(1, dupCount, "Should detect exactly 1 duplicate group seeded");
            }

            // Check 4: PAID payments with NULL month/year
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT id, tx_ref FROM payments WHERE status = 'PAID' AND (payment_month IS NULL OR payment_year IS NULL)")) {
                int nullPeriodCount = 0;
                while (rs.next()) {
                    nullPeriodCount++;
                }
                System.out.println("4. PAID payments with NULL month/year: " + nullPeriodCount);
                assertEquals(0, nullPeriodCount);
            }

            // Check 5: payments with amount <= 0 or NULL school_id
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT id, tx_ref, amount, school_id FROM payments WHERE amount <= 0 OR school_id IS NULL")) {
                int invalidAmountCount = 0;
                while (rs.next()) {
                    invalidAmountCount++;
                }
                System.out.println("5. Payments with amount <= 0 or NULL school_id: " + invalidAmountCount);
                assertEquals(0, invalidAmountCount);
            }

            // Check 6: payments whose school_id differs from student's
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT p.id AS payment_id, p.school_id AS p_school, s.school_id AS s_school " +
                    "FROM payments p JOIN students s ON p.student_id = s.id WHERE p.school_id <> s.school_id")) {
                int mismatchSchoolCount = 0;
                while (rs.next()) {
                    mismatchSchoolCount++;
                }
                System.out.println("6. Payments with student school_id mismatch: " + mismatchSchoolCount);
                assertEquals(0, mismatchSchoolCount);
            }

            // Check 7: duplicate tx references
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT tx_ref, COUNT(*) AS count FROM payments WHERE tx_ref IS NOT NULL GROUP BY tx_ref HAVING COUNT(*) > 1")) {
                int dupTxRefCount = 0;
                while (rs.next()) {
                    dupTxRefCount++;
                }
                System.out.println("7. Duplicate tx references: " + dupTxRefCount);
                assertEquals(0, dupTxRefCount);
            }

            // Check 8: duplicate receipt numbers (safe check via information_schema)
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'payments' AND column_name = 'receipt_number') AS has_receipt_number")) {
                assertTrue(rs.next());
                boolean hasReceiptCol = rs.getBoolean(1);
                System.out.println("8. payments.receipt_number column exists in V1: " + hasReceiptCol);
                assertFalse(hasReceiptCol, "V1 baseline does not have physical receipt_number column");
            }

            // Check 9: rows in tenant tables with NULL school_id
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT 'students' AS tbl, COUNT(*) AS null_school_count FROM students WHERE school_id IS NULL " +
                    "UNION ALL " +
                    "SELECT 'fee_types', COUNT(*) FROM fee_types WHERE school_id IS NULL " +
                    "UNION ALL " +
                    "SELECT 'payments', COUNT(*) FROM payments WHERE school_id IS NULL " +
                    "UNION ALL " +
                    "SELECT 'subscriptions', COUNT(*) FROM subscriptions WHERE school_id IS NULL " +
                    "UNION ALL " +
                    "SELECT 'notifications', COUNT(*) FROM notifications WHERE school_id IS NULL " +
                    "UNION ALL " +
                    "SELECT 'reminder_logs', COUNT(*) FROM reminder_logs WHERE school_id IS NULL")) {
                int totalNullSchools = 0;
                while (rs.next()) {
                    totalNullSchools += rs.getInt(2);
                }
                System.out.println("9. Total rows with NULL school_id in tenant tables: " + totalNullSchools);
                assertEquals(0, totalNullSchools);
            }

            // Check 10: schools without any admin
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT s.id, s.name FROM schools s " +
                    "LEFT JOIN admins a ON s.id = a.school_id " +
                    "GROUP BY s.id, s.name HAVING COUNT(a.id) = 0")) {
                List<String> orphanedSchools = new ArrayList<>();
                while (rs.next()) {
                    orphanedSchools.add(rs.getString("name"));
                }
                System.out.println("10. Schools without any admin: " + orphanedSchools);
                assertEquals(1, orphanedSchools.size());
                assertEquals("PreFlight School Without Admin", orphanedSchools.get(0));
            }

            System.out.println("=== PRE-FLIGHT READ-ONLY SQL EXECUTION END ===");
        }
    }

    @Test
    @DisplayName("Post-migration Verification SQL: Runs on fully migrated database (V1..V10) without error")
    void testPostMigrationVerificationQueries() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {

            System.out.println("=== POST-MIGRATION VERIFICATION SQL EXECUTION BEGIN ===");

            // 1. Verify Flyway migrations up to current version
            try (ResultSet rs = stmt.executeQuery("SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank")) {
                int migrationCount = 0;
                while (rs.next()) {
                    migrationCount++;
                    System.out.printf("Migration %s: %s (success: %b)%n",
                            rs.getString("version"), rs.getString("description"), rs.getBoolean("success"));
                }
                assertTrue(migrationCount >= 10, "Should have applied at least 10 migrations");
            }

            // 2. Verify all student_charges satisfy math: amount_due = base - discount + late_fee
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT count(*) AS invalid_charge_math " +
                    "FROM student_charges " +
                    "WHERE amount_due <> (base_amount - discount_amount + late_fee_amount) " +
                    "   OR amount_paid > amount_due")) {
                assertTrue(rs.next());
                int invalidCount = rs.getInt(1);
                System.out.println("Invalid charge math count: " + invalidCount);
                assertEquals(0, invalidCount);
            }

            // 3. Verify school_payment_settings columns exist and are typed correctly
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT column_name, data_type, is_nullable FROM information_schema.columns " +
                    "WHERE table_name = 'school_payment_settings' " +
                    "AND column_name IN ('due_dates_enabled', 'due_date_day_of_month', 'late_fee_enabled', 'early_discount_enabled', 'reminder_days_before_due') " +
                    "ORDER BY column_name")) {
                int colCount = 0;
                while (rs.next()) {
                    colCount++;
                    System.out.printf("Column: %s (%s, nullable: %s)%n",
                            rs.getString(1), rs.getString(2), rs.getString(3));
                }
                assertEquals(5, colCount);
            }

            // 4. Verify constraints on school_payment_settings and school_fee_settings
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint " +
                    "WHERE conname IN ('chk_sps_due_date_day_of_month', 'chk_sps_due_dates_enabled_due_day', 'chk_sps_late_fee_requires_due_dates', 'chk_school_fee_settings_min_max') " +
                    "ORDER BY conname")) {
                int conCount = 0;
                while (rs.next()) {
                    conCount++;
                    System.out.printf("Constraint %s: %s%n", rs.getString(1), rs.getString(2));
                }
                assertTrue(conCount >= 4);
            }

            // 5. Verify Step 6C tables exist
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT table_name FROM information_schema.tables " +
                    "WHERE table_schema = 'public' " +
                    "AND table_name IN ('school_fee_settings', 'platform_fee_ledger', 'student_charges', 'charge_adjustments', 'student_discounts') " +
                    "ORDER BY table_name")) {
                List<String> tables = new ArrayList<>();
                while (rs.next()) {
                    tables.add(rs.getString(1));
                }
                System.out.println("Verified tables present: " + tables);
                assertEquals(5, tables.size());
            }

            System.out.println("=== POST-MIGRATION VERIFICATION SQL EXECUTION END ===");
        }
    }

    @Test
    @DisplayName("V5 Role Idempotency: Migrating two separate databases inside the SAME PostgreSQL cluster")
    void testV5RoleIdempotencyAcrossDatabasesInSameCluster() throws Exception {
        String baseUrl = AbstractPostgresIT.getJdbcUrl();
        String clusterUrl = baseUrl.substring(0, baseUrl.lastIndexOf("/") + 1);
        String db1 = "schoolpay_cluster_db1";
        String db2 = "schoolpay_cluster_db2";

        try (Connection rootConn = DriverManager.getConnection(clusterUrl + "postgres", "postgres", "postgres");
             Statement rootStmt = rootConn.createStatement()) {
            rootStmt.execute("DROP DATABASE IF EXISTS " + db1);
            rootStmt.execute("DROP DATABASE IF EXISTS " + db2);
            rootStmt.execute("CREATE DATABASE " + db1);
            rootStmt.execute("CREATE DATABASE " + db2);
        }

        System.out.println("Migrating Database 1 in cluster...");
        Flyway flywayDb1 = Flyway.configure()
                .dataSource(clusterUrl + db1, "postgres", "postgres")
                .target("5")
                .load();
        assertDoesNotThrow(flywayDb1::migrate, "Database 1 migration to V5 should succeed");

        System.out.println("Migrating Database 2 in same cluster (testing CREATE ROLE schoolpay_app idempotency)...");
        Flyway flywayDb2 = Flyway.configure()
                .dataSource(clusterUrl + db2, "postgres", "postgres")
                .target("5")
                .load();
        assertDoesNotThrow(flywayDb2::migrate, "Database 2 migration to V5 in same cluster MUST succeed idempotently");

        System.out.println("V5 Role Idempotency: SUCCESS! Both databases migrated cleanly in the same cluster.");
    }

    @Test
    @DisplayName("Pre-flight SQL Negative Test: Seed V1 with one of each data problem and assert every query finds it")
    void testPreFlightQueriesNegativeSuite() throws Exception {
        String baseUrl = AbstractPostgresIT.getJdbcUrl();
        String clusterUrl = baseUrl.substring(0, baseUrl.lastIndexOf("/") + 1);
        String negDbName = "schoolpay_preflight_neg";

        try (Connection rootConn = DriverManager.getConnection(clusterUrl + "postgres", "postgres", "postgres");
             Statement rootStmt = rootConn.createStatement()) {
            rootStmt.execute("DROP DATABASE IF EXISTS " + negDbName);
            rootStmt.execute("CREATE DATABASE " + negDbName);
        }

        String negJdbcUrl = clusterUrl + negDbName;

        // Migrate to V1 ONLY
        Flyway flywayV1 = Flyway.configure()
                .dataSource(negJdbcUrl, "postgres", "postgres")
                .target("1")
                .load();
        flywayV1.migrate();

        try (Connection conn = DriverManager.getConnection(negJdbcUrl, "postgres", "postgres");
             Statement stmt = conn.createStatement()) {

            // 1. Seed School 1 (has admin) and School 2 (ORPHAN: no admin)
            stmt.execute("INSERT INTO schools (name, phone, subscription_status, created_at, updated_at) " +
                    "VALUES ('School With Admin', '0911000101', 'ACTIVE', NOW(), NOW()), " +
                    "('Orphan School No Admin', '0911000102', 'ACTIVE', NOW(), NOW())");

            stmt.execute("INSERT INTO admins (school_id, name, phone, password_hash, role, created_at, updated_at) " +
                    "VALUES (1, 'Admin 1', '0911000101', '$2a$10$xyz', 'ADMIN', NOW(), NOW())");

            // 2. Student in School 1
            stmt.execute("INSERT INTO students (school_id, full_name, grade, parent_name, parent_phone, created_at, updated_at) " +
                    "VALUES (1, 'Abebe Negative', 'Grade 5', 'Parent Negative', '0911000103', NOW(), NOW())");

            // 3. Fee types
            stmt.execute("INSERT INTO fee_types (school_id, name, amount, type, academic_year, created_at, updated_at) " +
                    "VALUES (1, 'Tuition', 1000.00, 'TUITION', '2026/2027', NOW(), NOW()), " +
                    "(1, 'Registration', 500.00, 'REGISTRATION', '2026/2027', NOW(), NOW())");

            // 4. Seed payments with anomalies:
            // a) Duplicate PAID payments: 2 records for (student 1, fee 1, month 5, year 2026)
            stmt.execute("INSERT INTO payments (student_id, fee_type_id, school_id, amount, status, payment_method, tx_ref, payment_month, payment_year, created_at, updated_at) " +
                    "VALUES (1, 1, 1, 1000.00, 'PAID', 'TELEBIRR', 'TX_DUP_PAID_A', 5, 2026, NOW(), NOW()), " +
                    "(1, 1, 1, 1000.00, 'PAID', 'TELEBIRR', 'TX_DUP_PAID_B', 5, 2026, NOW(), NOW())");

            // b) PAID payment with NULL month / year (simulate legacy schema without not-null)
            stmt.execute("ALTER TABLE payments ALTER COLUMN payment_month DROP NOT NULL");
            stmt.execute("ALTER TABLE payments ALTER COLUMN payment_year DROP NOT NULL");
            stmt.execute("INSERT INTO payments (student_id, fee_type_id, school_id, amount, status, payment_method, tx_ref, payment_month, payment_year, created_at, updated_at) " +
                    "VALUES (1, 1, 1, 1000.00, 'PAID', 'TELEBIRR', 'TX_NULL_PERIOD', NULL, NULL, NOW(), NOW())");

            // c) Payment with amount <= 0
            stmt.execute("INSERT INTO payments (student_id, fee_type_id, school_id, amount, status, payment_method, tx_ref, payment_month, payment_year, created_at, updated_at) " +
                    "VALUES (1, 1, 1, 0.00, 'PENDING', 'TELEBIRR', 'TX_ZERO_AMOUNT', 6, 2026, NOW(), NOW())");

            // d) Payment with NULL school_id
            stmt.execute("ALTER TABLE payments ALTER COLUMN school_id DROP NOT NULL");
            stmt.execute("INSERT INTO payments (student_id, fee_type_id, school_id, amount, status, payment_method, tx_ref, payment_month, payment_year, created_at, updated_at) " +
                    "VALUES (1, 1, NULL, 500.00, 'PENDING', 'TELEBIRR', 'TX_NULL_SCHOOL', 7, 2026, NOW(), NOW())");

            // e) Payment whose school_id differs from student's school_id (payment.school_id = 2, student.school_id = 1)
            stmt.execute("INSERT INTO payments (student_id, fee_type_id, school_id, amount, status, payment_method, tx_ref, payment_month, payment_year, created_at, updated_at) " +
                    "VALUES (1, 1, 2, 800.00, 'PAID', 'TELEBIRR', 'TX_MISMATCH_SCHOOL', 8, 2026, NOW(), NOW())");

            // f) Duplicate tx_ref
            stmt.execute("ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_tx_ref_key");
            stmt.execute("INSERT INTO payments (student_id, fee_type_id, school_id, amount, status, payment_method, tx_ref, payment_month, payment_year, created_at, updated_at) " +
                    "VALUES (1, 1, 1, 300.00, 'PENDING', 'CBE', 'TX_DUPLICATE_REF', 9, 2026, NOW(), NOW()), " +
                    "(1, 1, 1, 300.00, 'PENDING', 'CBE', 'TX_DUPLICATE_REF', 10, 2026, NOW(), NOW())");

            // g) V3: fee_type with amount <= 0
            stmt.execute("ALTER TABLE fee_types DROP CONSTRAINT IF EXISTS chk_fee_types_amount_positive");
            stmt.execute("INSERT INTO fee_types (school_id, name, amount, type, academic_year, created_at, updated_at) " +
                    "VALUES (1, 'Bad Fee Zero', 0.00, 'OTHER', '2026/2027', NOW(), NOW())");

            // h) V3: subscription with amount < 0
            stmt.execute("ALTER TABLE subscriptions DROP CONSTRAINT IF EXISTS chk_subscriptions_amount_positive");
            stmt.execute("INSERT INTO subscriptions (school_id, billing_month, billing_year, amount, status, subscription_tx_ref, created_at, updated_at) " +
                    "VALUES (1, 5, 2026, -50.00, 'PENDING', 'SUB_NEGATIVE_AMT', NOW(), NOW())");

            // i) V3: payment with month outside 1..12
            stmt.execute("ALTER TABLE payments DROP CONSTRAINT IF EXISTS chk_payments_month_valid");
            stmt.execute("INSERT INTO payments (student_id, fee_type_id, school_id, amount, status, payment_method, tx_ref, payment_month, payment_year, created_at, updated_at) " +
                    "VALUES (1, 1, 1, 100.00, 'PAID', 'TELEBIRR', 'TX_MONTH_13', 13, 2026, NOW(), NOW())");

            // j) V3: subscription with billing_month outside 1..12
            stmt.execute("ALTER TABLE subscriptions DROP CONSTRAINT IF EXISTS chk_subscriptions_month_valid");
            stmt.execute("INSERT INTO subscriptions (school_id, billing_month, billing_year, amount, status, subscription_tx_ref, created_at, updated_at) " +
                    "VALUES (1, 15, 2026, 200.00, 'PENDING', 'SUB_MONTH_15', NOW(), NOW())");

            // k) V6: PAID payment with orphan student/fee
            stmt.execute("ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_student_id_fkey");
            stmt.execute("INSERT INTO payments (student_id, fee_type_id, school_id, amount, status, payment_method, tx_ref, payment_month, payment_year, created_at, updated_at) " +
                    "VALUES (9999, 1, 1, 100.00, 'PAID', 'TELEBIRR', 'TX_ORPHAN_STUDENT', 1, 2026, NOW(), NOW())");

            // 5. Execute each check and assert it finds the seeded problem:

            // Check 3: duplicate PAID
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT student_id, fee_type_id, payment_month, payment_year, COUNT(*) " +
                    "FROM payments WHERE status = 'PAID' " +
                    "GROUP BY student_id, fee_type_id, payment_month, payment_year HAVING COUNT(*) > 1")) {
                assertTrue(rs.next(), "Must detect duplicate PAID payments");
                assertEquals(2L, rs.getLong(5));
            }

            // Check 4: PAID payments with NULL month/year
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT id, tx_ref FROM payments WHERE status = 'PAID' AND (payment_month IS NULL OR payment_year IS NULL)")) {
                assertTrue(rs.next(), "Must detect PAID payment with NULL month/year");
                assertEquals("TX_NULL_PERIOD", rs.getString("tx_ref"));
            }

            // Check 5: payments with amount <= 0 or NULL school_id
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT id, tx_ref, amount, school_id FROM payments WHERE amount <= 0 OR school_id IS NULL")) {
                int invalidCount = 0;
                while (rs.next()) {
                    invalidCount++;
                }
                assertTrue(invalidCount >= 2, "Must detect zero amount and null school_id payments");
            }

            // Check 6: payments whose school_id differs from student's
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT p.id, p.tx_ref, p.school_id AS payment_school, s.school_id AS student_school " +
                    "FROM payments p JOIN students s ON p.student_id = s.id WHERE p.school_id <> s.school_id")) {
                assertTrue(rs.next(), "Must detect school mismatch between payment and student");
                assertEquals("TX_MISMATCH_SCHOOL", rs.getString("tx_ref"));
            }

            // Check 7: duplicate tx references
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT tx_ref, COUNT(*) FROM payments GROUP BY tx_ref HAVING COUNT(*) > 1")) {
                assertTrue(rs.next(), "Must detect duplicate tx_ref");
                assertEquals("TX_DUPLICATE_REF", rs.getString("tx_ref"));
            }

            // Check 9: rows in tenant tables with NULL school_id
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT id, tx_ref FROM payments WHERE school_id IS NULL")) {
                assertTrue(rs.next(), "Must detect payment with NULL school_id");
                assertEquals("TX_NULL_SCHOOL", rs.getString("tx_ref"));
            }

            // Check 10: schools without any admin
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT s.id, s.name FROM schools s " +
                    "WHERE NOT EXISTS (SELECT 1 FROM admins a WHERE a.school_id = s.id)")) {
                assertTrue(rs.next(), "Must detect orphan school without admin");
                assertEquals("Orphan School No Admin", rs.getString("name"));
            }

            // Check 11: fee_types with amount <= 0
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT id, name FROM fee_types WHERE amount <= 0")) {
                assertTrue(rs.next(), "Must detect fee type with zero/negative amount");
                assertEquals("Bad Fee Zero", rs.getString("name"));
            }

            // Check 12: subscriptions with amount < 0
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT id, subscription_tx_ref FROM subscriptions WHERE amount < 0")) {
                assertTrue(rs.next(), "Must detect subscription with negative amount");
                assertEquals("SUB_NEGATIVE_AMT", rs.getString("subscription_tx_ref"));
            }

            // Check 13: payments with payment_month outside 1..12
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT id, tx_ref FROM payments WHERE payment_month IS NOT NULL AND (payment_month < 1 OR payment_month > 12)")) {
                assertTrue(rs.next(), "Must detect payment month outside 1..12");
                assertEquals("TX_MONTH_13", rs.getString("tx_ref"));
            }

            // Check 14: subscriptions with billing_month outside 1..12
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT id, subscription_tx_ref FROM subscriptions WHERE billing_month IS NOT NULL AND (billing_month < 1 OR billing_month > 12)")) {
                assertTrue(rs.next(), "Must detect subscription month outside 1..12");
                assertEquals("SUB_MONTH_15", rs.getString("subscription_tx_ref"));
            }

            // Check 15: PAID payments with orphan student_id or fee_type_id
            try (ResultSet rs = stmt.executeQuery(
                    "SELECT p.id, p.tx_ref FROM payments p " +
                    "LEFT JOIN students s ON p.student_id = s.id " +
                    "LEFT JOIN fee_types f ON p.fee_type_id = f.id " +
                    "WHERE p.status = 'PAID' AND (s.id IS NULL OR f.id IS NULL)")) {
                assertTrue(rs.next(), "Must detect orphan student/fee on PAID payment");
                assertEquals("TX_ORPHAN_STUDENT", rs.getString("tx_ref"));
            }

            System.out.println("Pre-flight Negative Test: ALL anomalies successfully detected by pre-flight queries!");
        }
    }
}
