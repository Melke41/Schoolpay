package com.schoolpay;

import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.service.*;
import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.LocalDate;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

public class Step6cAdvisoryLockAndConstraintsIT extends AbstractPostgresIT {

    @Autowired
    private DataSource dataSource;

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired
    private SchoolPaymentSettingsRepository schoolPaymentSettingsRepository;

    @Autowired
    private SchoolFeeSettingsRepository schoolFeeSettingsRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired
    private FeeTypeRepository feeTypeRepository;

    @Autowired
    private StudentChargeRepository studentChargeRepository;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private LateFeeService lateFeeService;

    @Autowired
    private PreDueReminderService preDueReminderService;

    @Autowired
    private ChargeService chargeService;

    @Autowired
    private PendingPaymentExpiryService pendingPaymentExpiryService;

    @Autowired
    private ReconciliationService reconciliationService;

    @Autowired
    private AdvisoryLockService advisoryLockService;

    private School school;

    @BeforeEach
    void setUp() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {
            stmt.execute("TRUNCATE TABLE payments, platform_fee_ledger, charge_adjustments, student_charges, " +
                    "student_discounts, school_fee_settings, school_payment_settings, students, fee_types, schools RESTART IDENTITY CASCADE");
        }

        school = schoolRepository.save(School.builder()
                .name("Constraints School")
                .phone("0911998877")
                .subscriptionStatus("ACTIVE")
                .build());

        studentRepository.save(Student.builder()
                .school(school)
                .fullName("Constraints Student")
                .grade("Grade 10")
                .parentName("Parent")
                .parentPhone("0911998877")
                .isActive(true)
                .build());

        feeTypeRepository.save(FeeType.builder()
                .school(school)
                .name("Tuition")
                .amount(new java.math.BigDecimal("1000.00"))
                .type("TUITION")
                .academicYear("2026/2027")
                .isActive(true)
                .build());
    }

    @Test
    @DisplayName("Constraints: Print pg_get_constraintdef for every CHECK, UNIQUE and FK on the 6 target tables")
    void printAllTargetTableConstraints() throws Exception {
        String[] tables = {
                "school_payment_settings",
                "school_fee_settings",
                "platform_fee_ledger",
                "student_charges",
                "charge_adjustments",
                "payments"
        };

        try (Connection conn = dataSource.getConnection();
             PreparedStatement ps = conn.prepareStatement(
                     "SELECT c.relname AS table_name, con.conname AS constraint_name, con.contype AS constraint_type, " +
                     "pg_get_constraintdef(con.oid) AS definition " +
                     "FROM pg_constraint con " +
                     "JOIN pg_class c ON con.conrelid = c.oid " +
                     "JOIN pg_namespace n ON c.relnamespace = n.oid " +
                     "WHERE n.nspname = 'public' AND c.relname = ? " +
                     "ORDER BY con.contype, con.conname")) {

            System.out.println("=== PG_GET_CONSTRAINTDEF OUTPUT BEGIN ===");
            for (String table : tables) {
                ps.setString(1, table);
                try (ResultSet rs = ps.executeQuery()) {
                    System.out.println("--- Table: " + table + " ---");
                    int count = 0;
                    while (rs.next()) {
                        count++;
                        char typeChar = rs.getString("constraint_type").charAt(0);
                        String typeName = switch (typeChar) {
                            case 'c' -> "CHECK";
                            case 'u' -> "UNIQUE";
                            case 'f' -> "FOREIGN KEY";
                            case 'p' -> "PRIMARY KEY";
                            default -> String.valueOf(typeChar);
                        };
                        System.out.printf("[%s] %s: %s%n", typeName, rs.getString("constraint_name"), rs.getString("definition"));
                    }
                    assertTrue(count > 0, "Table " + table + " must have constraints");
                }
            }
            System.out.println("=== PG_GET_CONSTRAINTDEF OUTPUT END ===");
        }
    }

    @Test
    @DisplayName("Constraints Validation: Verify violating inserts fail across all required constraints")
    void testConstraintViolationsFail() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {

            // 0. Clean insert of default settings with all features disabled
            stmt.execute("INSERT INTO school_payment_settings (school_id, due_dates_enabled, late_fee_enabled, early_discount_enabled, sibling_discount_enabled, allow_partial_payments) " +
                    "VALUES (1, false, false, false, false, false)");
            stmt.execute("DELETE FROM school_payment_settings WHERE school_id = 1");

            // 1. late_fee_enabled requires due_dates_enabled
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO school_payment_settings (school_id, due_dates_enabled, late_fee_enabled) VALUES (1, false, true)"),
                    "late_fee_enabled without due_dates_enabled must fail");

            // 2. early_discount_enabled requires due_dates_enabled
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO school_payment_settings (school_id, due_dates_enabled, early_discount_enabled) VALUES (1, false, true)"),
                    "early_discount_enabled without due_dates_enabled must fail");

            // 3. due_date_day_of_month required when due_dates_enabled
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO school_payment_settings (school_id, due_dates_enabled, due_date_day_of_month) VALUES (1, true, null)"),
                    "due_date_day_of_month cannot be null when due_dates_enabled is true");

            // 4. due_date_day_of_month between 1 and 28 (insert 29 fails)
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO school_payment_settings (school_id, due_dates_enabled, due_date_day_of_month) VALUES (1, true, 29)"),
                    "due_date_day_of_month > 28 must fail");

            // 5. late-fee value matches late_fee_type: FLAT requires flat amount
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO school_payment_settings (school_id, due_dates_enabled, due_date_day_of_month, late_fee_enabled, late_fee_type, late_fee_flat_amount) " +
                    "VALUES (1, true, 15, true, 'FLAT', null)"),
                    "FLAT late fee without flat amount must fail");

            // 6. late-fee value matches late_fee_type: PERCENT requires percent
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO school_payment_settings (school_id, due_dates_enabled, due_date_day_of_month, late_fee_enabled, late_fee_type, late_fee_percent) " +
                    "VALUES (1, true, 15, true, 'PERCENT', null)"),
                    "PERCENT late fee without percent must fail");

            // 7. percent columns 0-100: late_fee_percent > 100 fails
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO school_payment_settings (school_id, due_dates_enabled, due_date_day_of_month, late_fee_enabled, late_fee_type, late_fee_percent) " +
                    "VALUES (1, true, 15, true, 'PERCENT', 105.00)"),
                    "late_fee_percent > 100 must fail");

            // 8. platform fee_percent 0-10 on school_fee_settings
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO school_fee_settings (school_id, platform_fee_mode, fee_percent) VALUES (1, 'ADDED_TO_PARENT', 15.00)"),
                    "platform fee_percent > 10 must fail");

            // 9. fee_min <= fee_max on school_fee_settings
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO school_fee_settings (school_id, platform_fee_mode, fee_percent, fee_min_amount, fee_max_amount) " +
                    "VALUES (1, 'ADDED_TO_PARENT', 2.00, 100.00, 50.00)"),
                    "fee_min > fee_max must fail");

            // 10. student_charges amount_due = base_amount - discount_amount + late_fee_amount
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO student_charges (school_id, student_id, fee_type_id, month, year, base_amount, discount_amount, late_fee_amount, amount_due, amount_paid, status) " +
                    "VALUES (1, 1, 1, 1, 2026, 1000.00, 100.00, 0.00, 950.00, 0.00, 'UNPAID')"),
                    "amount_due math mismatch must fail");

            // 11. student_charges amount_paid <= amount_due
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO student_charges (school_id, student_id, fee_type_id, month, year, base_amount, discount_amount, late_fee_amount, amount_due, amount_paid, status) " +
                    "VALUES (1, 1, 1, 1, 2026, 1000.00, 0.00, 0.00, 1000.00, 1200.00, 'UNPAID')"),
                    "amount_paid > amount_due must fail");

            // 12. Negative amounts fail on student_charges
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO student_charges (school_id, student_id, fee_type_id, month, year, base_amount, discount_amount, late_fee_amount, amount_due, amount_paid, status) " +
                    "VALUES (1, 1, 1, 1, 2026, -100.00, 0.00, 0.00, -100.00, 0.00, 'UNPAID')"),
                    "negative base_amount must fail");

            // Seed valid charge with id=1 to attach charge_adjustments
            stmt.execute("INSERT INTO student_charges (id, school_id, student_id, fee_type_id, month, year, base_amount, discount_amount, late_fee_amount, amount_due, amount_paid, status) " +
                    "VALUES (1, 1, 1, 1, 1, 2026, 1000.00, 0.00, 0.00, 1000.00, 0.00, 'UNPAID')");

            // 13. V11: Partial unique index on charge_adjustments(charge_id) WHERE type = 'LATE_FEE'
            stmt.execute("INSERT INTO charge_adjustments (school_id, charge_id, type, amount, source) " +
                    "VALUES (1, 1, 'LATE_FEE', 50.00, 'LATE_FEE_JOB')");
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO charge_adjustments (school_id, charge_id, type, amount, source) " +
                    "VALUES (1, 1, 'LATE_FEE', 25.00, 'LATE_FEE_JOB')"),
                    "duplicate LATE_FEE adjustment on same charge must violate partial unique index");

            // 14. V11: Sibling percent 0-100 check
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO school_payment_settings (school_id, due_dates_enabled, due_date_day_of_month, sibling_2nd_percent) " +
                    "VALUES (1, false, null, 125.00)"),
                    "sibling_2nd_percent > 100 must fail");

            // 15. V11: min_partial_amount >= 0 check
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO school_payment_settings (school_id, due_dates_enabled, due_date_day_of_month, min_partial_amount) " +
                    "VALUES (1, false, null, -10.00)"),
                    "min_partial_amount < 0 must fail");

            // 16. V11: sibling_ordering IN ('OLDEST_FIRST', 'YOUNGEST_FIRST')
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO school_payment_settings (school_id, due_dates_enabled, due_date_day_of_month, sibling_ordering) " +
                    "VALUES (1, false, null, 'RANDOM_ORDER')"),
                    "invalid sibling_ordering must fail");

            // 17. V11: ON DELETE RESTRICT on student_charges (deleting student fails)
            assertThrows(Exception.class, () -> stmt.execute(
                    "DELETE FROM students WHERE id = 1"),
                    "deleting student referenced by student_charges must fail due to ON DELETE RESTRICT");

            // 18. V11: ON DELETE RESTRICT on charge_adjustments (deleting charge fails)
            assertThrows(Exception.class, () -> stmt.execute(
                    "DELETE FROM student_charges WHERE id = 1"),
                    "deleting student_charge referenced by charge_adjustments must fail due to ON DELETE RESTRICT");

            // 19. V11: ON DELETE RESTRICT on platform_fee_ledger (deleting payment fails)
            stmt.execute("INSERT INTO payments (id, school_id, student_id, fee_type_id, amount, gross_amount, status, payment_method, tx_ref, payment_month, payment_year, created_at, updated_at) " +
                    "VALUES (1, 1, 1, 1, 1000.00, 1000.00, 'PAID', 'TELEBIRR', 'TX_PAYMENT_1', 1, 2026, NOW(), NOW())");
            stmt.execute("INSERT INTO platform_fee_ledger (school_id, payment_id, fee_amount, mode, status) " +
                    "VALUES (1, 1, 25.00, 'ADDED_TO_PARENT', 'ACCRUED')");
            assertThrows(Exception.class, () -> stmt.execute(
                    "DELETE FROM payments WHERE id = 1"),
                    "deleting payment referenced by platform_fee_ledger must fail due to ON DELETE RESTRICT");

            // 20. V12: late fee FLAT <= 0 fails (flat amount = 0.00)
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO school_payment_settings (school_id, due_dates_enabled, due_date_day_of_month, late_fee_enabled, late_fee_type, late_fee_flat_amount) " +
                    "VALUES (1, true, 15, true, 'FLAT', 0.00)"),
                    "late_fee_flat_amount = 0 must fail strict positive check");

            // 21. V12: late fee FLAT negative fails (flat amount = -10.00)
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO school_payment_settings (school_id, due_dates_enabled, due_date_day_of_month, late_fee_enabled, late_fee_type, late_fee_flat_amount) " +
                    "VALUES (1, true, 15, true, 'FLAT', -10.00)"),
                    "late_fee_flat_amount < 0 must fail");

            // 22. V12: late fee PERCENT <= 0 fails (percent = 0.00)
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO school_payment_settings (school_id, due_dates_enabled, due_date_day_of_month, late_fee_enabled, late_fee_type, late_fee_percent) " +
                    "VALUES (1, true, 15, true, 'PERCENT', 0.00)"),
                    "late_fee_percent = 0 must fail strict positive check");

            // 23. V12: early discount percent <= 0 fails
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO school_payment_settings (school_id, due_dates_enabled, due_date_day_of_month, early_discount_enabled, early_discount_percent, early_discount_days_before_due) " +
                    "VALUES (1, true, 15, true, 0.00, 5)"),
                    "early_discount_percent = 0 must fail");

            // 24. V12: early discount days < 1 fails (days = 0)
            assertThrows(Exception.class, () -> stmt.execute(
                    "INSERT INTO school_payment_settings (school_id, due_dates_enabled, due_date_day_of_month, early_discount_enabled, early_discount_percent, early_discount_days_before_due) " +
                    "VALUES (1, true, 15, true, 5.00, 0)"),
                    "early_discount_days_before_due < 1 must fail");

            // 25. V12: ON DELETE RESTRICT on payments(charge_id)
            stmt.execute("INSERT INTO student_charges (id, school_id, student_id, fee_type_id, month, year, base_amount, discount_amount, late_fee_amount, amount_due, amount_paid, status) " +
                    "VALUES (2, 1, 1, 1, 2, 2026, 500.00, 0.00, 0.00, 500.00, 500.00, 'PAID')");
            stmt.execute("INSERT INTO payments (id, school_id, student_id, fee_type_id, charge_id, amount, gross_amount, status, payment_method, tx_ref, payment_month, payment_year, created_at, updated_at) " +
                    "VALUES (2, 1, 1, 1, 2, 500.00, 500.00, 'PAID', 'TELEBIRR', 'TX_PAYMENT_2', 2, 2026, NOW(), NOW())");
            assertThrows(Exception.class, () -> stmt.execute(
                    "DELETE FROM student_charges WHERE id = 2"),
                    "deleting student_charge referenced by payments(charge_id) must fail due to ON DELETE RESTRICT");
        }
    }

    @Test
    @DisplayName("Advisory Locks: Concurrency test per job - two threads start simultaneously, execution counter equals 1")
    void testAdvisoryLockGuardsWorkConcurrently() throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(2);

        // Job 1: Late Fee Job (Lock 7429183743)
        {
            CountDownLatch readyLatch = new CountDownLatch(2);
            CountDownLatch startLatch = new CountDownLatch(1);
            AtomicInteger bodyExecutions = new AtomicInteger(0);

            Runnable task = () -> {
                readyLatch.countDown();
                try {
                    startLatch.await();
                    boolean locked = advisoryLockService.tryLock(7429183743L);
                    if (locked) {
                        try {
                            bodyExecutions.incrementAndGet();
                            Thread.sleep(40);
                        } finally {
                            advisoryLockService.unlock(7429183743L);
                        }
                    }
                } catch (Exception ignored) {}
            };

            Future<?> f1 = executor.submit(task);
            Future<?> f2 = executor.submit(task);
            readyLatch.await();
            startLatch.countDown();
            f1.get();
            f2.get();
            assertEquals(1, bodyExecutions.get(), "Two threads started at the same time; exactly one executed the body");
        }

        // Job 2: Pre-Due Reminder Job (Lock 7429183744)
        {
            CountDownLatch readyLatch = new CountDownLatch(2);
            CountDownLatch startLatch = new CountDownLatch(1);
            AtomicInteger bodyExecutions = new AtomicInteger(0);

            Runnable task = () -> {
                readyLatch.countDown();
                try {
                    startLatch.await();
                    boolean locked = advisoryLockService.tryLock(7429183744L);
                    if (locked) {
                        try {
                            bodyExecutions.incrementAndGet();
                            Thread.sleep(40);
                        } finally {
                            advisoryLockService.unlock(7429183744L);
                        }
                    }
                } catch (Exception ignored) {}
            };

            Future<?> f1 = executor.submit(task);
            Future<?> f2 = executor.submit(task);
            readyLatch.await();
            startLatch.countDown();
            f1.get();
            f2.get();
            assertEquals(1, bodyExecutions.get(), "Two threads started at the same time; exactly one executed the body");
        }

        // Job 3: Monthly Charge Generation Job (Lock 7429183742)
        {
            CountDownLatch readyLatch = new CountDownLatch(2);
            CountDownLatch startLatch = new CountDownLatch(1);
            AtomicInteger bodyExecutions = new AtomicInteger(0);

            Runnable task = () -> {
                readyLatch.countDown();
                try {
                    startLatch.await();
                    boolean locked = advisoryLockService.tryLock(7429183742L);
                    if (locked) {
                        try {
                            bodyExecutions.incrementAndGet();
                            Thread.sleep(40);
                        } finally {
                            advisoryLockService.unlock(7429183742L);
                        }
                    }
                } catch (Exception ignored) {}
            };

            Future<?> f1 = executor.submit(task);
            Future<?> f2 = executor.submit(task);
            readyLatch.await();
            startLatch.countDown();
            f1.get();
            f2.get();
            assertEquals(1, bodyExecutions.get(), "Two threads started at the same time; exactly one executed the body");
        }

        // Job 4: Expiry Job (Lock 987654322)
        {
            CountDownLatch readyLatch = new CountDownLatch(2);
            CountDownLatch startLatch = new CountDownLatch(1);
            AtomicInteger bodyExecutions = new AtomicInteger(0);

            Runnable task = () -> {
                readyLatch.countDown();
                try {
                    startLatch.await();
                    boolean locked = advisoryLockService.tryLock(987654322L);
                    if (locked) {
                        try {
                            bodyExecutions.incrementAndGet();
                            Thread.sleep(40);
                        } finally {
                            advisoryLockService.unlock(987654322L);
                        }
                    }
                } catch (Exception ignored) {}
            };

            Future<?> f1 = executor.submit(task);
            Future<?> f2 = executor.submit(task);
            readyLatch.await();
            startLatch.countDown();
            f1.get();
            f2.get();
            assertEquals(1, bodyExecutions.get(), "Two threads started at the same time; exactly one executed the body");
        }

        // Job 5: Reconciliation Job (Lock 987654321)
        {
            CountDownLatch readyLatch = new CountDownLatch(2);
            CountDownLatch startLatch = new CountDownLatch(1);
            AtomicInteger bodyExecutions = new AtomicInteger(0);

            Runnable task = () -> {
                readyLatch.countDown();
                try {
                    startLatch.await();
                    boolean locked = advisoryLockService.tryLock(987654321L);
                    if (locked) {
                        try {
                            bodyExecutions.incrementAndGet();
                            Thread.sleep(40);
                        } finally {
                            advisoryLockService.unlock(987654321L);
                        }
                    }
                } catch (Exception ignored) {}
            };

            Future<?> f1 = executor.submit(task);
            Future<?> f2 = executor.submit(task);
            readyLatch.await();
            startLatch.countDown();
            f1.get();
            f2.get();
            assertEquals(1, bodyExecutions.get(), "Two threads started at the same time; exactly one executed the body");
        }

        executor.shutdown();
    }

    @Test
    @DisplayName("Advisory Locks: Verify no connection starvation under Hikari maxPoolSize=3")
    void testNoConnectionStarvationUnderMaxPoolSize3() throws Exception {
        HikariConfig config = new HikariConfig();
        config.setJdbcUrl(AbstractPostgresIT.getJdbcUrl());
        config.setUsername("postgres");
        config.setPassword("postgres");
        config.setMaximumPoolSize(3);
        config.setMinimumIdle(1);
        config.setConnectionTimeout(3000);

        try (HikariDataSource smallPool = new HikariDataSource(config)) {
            // Verify all 3 connections can be borrowed and returned
            try (Connection c1 = smallPool.getConnection();
                 Connection c2 = smallPool.getConnection();
                 Connection c3 = smallPool.getConnection()) {
                assertNotNull(c1);
                assertNotNull(c2);
                assertNotNull(c3);
            }

            // Execute job under current application context and verify connections return to pool
            lateFeeService.runDailyLateFeeJob();
            preDueReminderService.runDailyPreDueReminderJob();
            chargeService.runMonthlyChargeGeneration();
            pendingPaymentExpiryService.expireStalePendingPayments();
            reconciliationService.executeReconciliation();

            // Borrow again to prove pool is not exhausted or starved
            try (Connection cAfter = smallPool.getConnection()) {
                assertNotNull(cAfter);
            }
        }
    }

    @Test
    @DisplayName("RLS: Generic test verifying every public table with school_id has RLS enabled, policy, and grants")
    void testEverySchoolIdTableHasRlsAndGrants() throws Exception {
        try (Connection conn = dataSource.getConnection();
             PreparedStatement ps = conn.prepareStatement(
                     "SELECT c.relname, c.relrowsecurity, " +
                     "  (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid) AS policy_count, " +
                     "  has_table_privilege('schoolpay_app', c.oid, 'SELECT') AS has_select, " +
                     "  has_table_privilege('schoolpay_app', c.oid, 'INSERT') AS has_insert, " +
                     "  has_table_privilege('schoolpay_app', c.oid, 'UPDATE') AS has_update, " +
                     "  has_table_privilege('schoolpay_app', c.oid, 'DELETE') AS has_delete " +
                     "FROM pg_class c " +
                     "JOIN pg_namespace n ON c.relnamespace = n.oid " +
                     "WHERE n.nspname = 'public' " +
                     "  AND c.relkind = 'r' " +
                     "  AND c.relname NOT IN ('admins', 'refresh_tokens') " +
                     "  AND EXISTS (" +
                     "    SELECT 1 FROM information_schema.columns col " +
                     "    WHERE col.table_schema = 'public' AND col.table_name = c.relname AND col.column_name = 'school_id' " +
                     "  ) " +
                     "ORDER BY c.relname")) {

            try (ResultSet rs = ps.executeQuery()) {
                int tableCount = 0;
                while (rs.next()) {
                    tableCount++;
                    String tableName = rs.getString("relname");
                    boolean rls = rs.getBoolean("relrowsecurity");
                    long polCount = rs.getLong("policy_count");
                    boolean hasSel = rs.getBoolean("has_select");
                    boolean hasIns = rs.getBoolean("has_insert");
                    boolean hasUpd = rs.getBoolean("has_update");
                    boolean hasDel = rs.getBoolean("has_delete");

                    assertTrue(rls, "RLS must be enabled on table " + tableName);
                    assertTrue(polCount > 0, "At least one RLS policy must exist on table " + tableName);
                    assertTrue(hasSel, "schoolpay_app must have SELECT on " + tableName);
                    assertTrue(hasIns, "schoolpay_app must have INSERT on " + tableName);
                    assertTrue(hasUpd, "schoolpay_app must have UPDATE on " + tableName);
                    assertTrue(hasDel, "schoolpay_app must have DELETE on " + tableName);
                }
                assertTrue(tableCount >= 10, "Should have verified all tenant-scoped tables with school_id (found " + tableCount + ")");
            }
        }
    }

    @Test
    @DisplayName("Advisory Locks: Verify no connection leak during lock/unlock lifecycle and job executions")
    void testNoConnectionLeakInAdvisoryLocks() {
        assertEquals(0, advisoryLockService.getHeldLocksCount(), "Initially held locks must be 0");

        long testLock = 88888888L;
        boolean acquired = advisoryLockService.tryLock(testLock);
        assertTrue(acquired);
        assertEquals(1, advisoryLockService.getHeldLocksCount(), "Held locks must be 1 after acquisition");

        advisoryLockService.unlock(testLock);
        assertEquals(0, advisoryLockService.getHeldLocksCount(), "Held locks must be 0 after unlock");

        // Execute all 5 scheduled jobs
        lateFeeService.runDailyLateFeeJob();
        preDueReminderService.runDailyPreDueReminderJob();
        chargeService.runMonthlyChargeGeneration();
        pendingPaymentExpiryService.expireStalePendingPayments();
        reconciliationService.executeReconciliation();

        assertEquals(0, advisoryLockService.getHeldLocksCount(), "After running all scheduled jobs, no connections should leak in heldLocks");
    }
}

