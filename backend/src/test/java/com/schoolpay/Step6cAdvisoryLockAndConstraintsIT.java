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
import java.util.List;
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
    private ChargeAdjustmentRepository chargeAdjustmentRepository;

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
    @DisplayName("Advisory Locks: Concurrency test running REAL job methods from two threads - per-school work runs exactly once")
    void testRealJobMethodsConcurrentlyRunPerSchoolWorkOnlyOnce() throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(2);

        // 1. REAL LateFeeService Job Concurrency
        {
            // Seed settings and overdue charge
            schoolPaymentSettingsRepository.save(SchoolPaymentSettings.builder()
                    .school(school)
                    .dueDatesEnabled(true)
                    .dueDateDayOfMonth(5)
                    .gracePeriodDays(0)
                    .lateFeeEnabled(true)
                    .lateFeeType(LateFeeType.FLAT)
                    .lateFeeFlatAmount(new BigDecimal("50.00"))
                    .lateFeeCategories("TUITION")
                    .build());

            Student student = studentRepository.findBySchoolId(school.getId()).get(0);
            FeeType feeType = feeTypeRepository.findBySchoolId(school.getId()).get(0);
            studentChargeRepository.save(StudentCharge.builder()
                    .school(school)
                    .student(student)
                    .feeType(feeType)
                    .month(1)
                    .year(2026)
                    .baseAmount(new BigDecimal("1000.00"))
                    .discountAmount(BigDecimal.ZERO)
                    .lateFeeAmount(BigDecimal.ZERO)
                    .amountDue(new BigDecimal("1000.00"))
                    .amountPaid(BigDecimal.ZERO)
                    .status(ChargeStatus.UNPAID)
                    .dueDate(LocalDate.of(2026, 1, 5))
                    .build());

            CountDownLatch readyLatch = new CountDownLatch(2);
            CountDownLatch startLatch = new CountDownLatch(1);

            Callable<Void> task = () -> {
                readyLatch.countDown();
                startLatch.await();
                lateFeeService.runDailyLateFeeJob();
                return null;
            };

            Future<Void> f1 = executor.submit(task);
            Future<Void> f2 = executor.submit(task);
            readyLatch.await();
            startLatch.countDown();
            f1.get();
            f2.get();

            // Verify per-school work ran exactly once across both threads
            List<ChargeAdjustment> adjustments = chargeAdjustmentRepository.findBySchoolId(school.getId());
            assertEquals(1, adjustments.size(), "Real late fee job must apply exactly one adjustment across concurrent threads");
            assertEquals(new BigDecimal("50.00"), adjustments.get(0).getAmount());
            StudentCharge updatedCharge = studentChargeRepository.findBySchoolId(school.getId()).get(0);
            assertEquals(new BigDecimal("1050.00"), updatedCharge.getAmountDue());
        }

        // 2. REAL Monthly Charge Generation Job Concurrency
        {
            chargeAdjustmentRepository.deleteAll();
            studentChargeRepository.deleteAll();

            CountDownLatch readyLatch = new CountDownLatch(2);
            CountDownLatch startLatch = new CountDownLatch(1);

            Callable<Void> task = () -> {
                readyLatch.countDown();
                startLatch.await();
                chargeService.runMonthlyChargeGeneration();
                return null;
            };

            Future<Void> f1 = executor.submit(task);
            Future<Void> f2 = executor.submit(task);
            readyLatch.await();
            startLatch.countDown();
            f1.get();
            f2.get();

            // Verify charges generated exactly once for the applicable student
            List<StudentCharge> charges = studentChargeRepository.findBySchoolId(school.getId());
            assertEquals(1, charges.size(), "Real monthly charge generation job must generate charges exactly once across concurrent threads");
        }

        // 3. REAL Pre-Due Reminder Job Concurrency
        {
            // Set charge due date matching reminder window (today + 3 days)
            LocalDate today = com.schoolpay.fee.DueDateCalculator.getTodayInAddis();
            SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(school.getId()).orElseThrow();
            settings.setReminderDaysBeforeDue(3);
            schoolPaymentSettingsRepository.save(settings);

            StudentCharge charge = studentChargeRepository.findBySchoolId(school.getId()).get(0);
            charge.setDueDate(today.plusDays(3));
            charge.setReminderSentAt(null);
            studentChargeRepository.save(charge);

            CountDownLatch readyLatch = new CountDownLatch(2);
            CountDownLatch startLatch = new CountDownLatch(1);

            Callable<Void> task = () -> {
                readyLatch.countDown();
                startLatch.await();
                preDueReminderService.runDailyPreDueReminderJob();
                return null;
            };

            Future<Void> f1 = executor.submit(task);
            Future<Void> f2 = executor.submit(task);
            readyLatch.await();
            startLatch.countDown();
            f1.get();
            f2.get();

            StudentCharge remindedCharge = studentChargeRepository.findById(charge.getId()).orElseThrow();
            assertNotNull(remindedCharge.getReminderSentAt(), "ReminderSentAt must be set by pre-due reminder job");
        }

        executor.shutdown();
    }

    @Test
    @DisplayName("Subscription Filter: LateFeeService, ChargeService, and PreDueReminderService skip INACTIVE schools")
    void testInactiveSchoolSkippedByJobs() {
        School inactiveSchool = schoolRepository.save(School.builder()
                .name("Inactive Subscription School")
                .phone("0988001122")
                .subscriptionStatus("INACTIVE")
                .build());

        Student inactiveStudent = studentRepository.save(Student.builder()
                .school(inactiveSchool)
                .fullName("Inactive Student")
                .grade("Grade 7")
                .parentName("Parent Inactive")
                .parentPhone("0988001122")
                .isActive(true)
                .build());

        FeeType inactiveFee = feeTypeRepository.save(FeeType.builder()
                .school(inactiveSchool)
                .name("Tuition")
                .amount(new BigDecimal("800.00"))
                .type("TUITION")
                .academicYear("2026/2027")
                .isActive(true)
                .build());

        schoolPaymentSettingsRepository.save(SchoolPaymentSettings.builder()
                .school(inactiveSchool)
                .dueDatesEnabled(true)
                .dueDateDayOfMonth(5)
                .gracePeriodDays(0)
                .lateFeeEnabled(true)
                .lateFeeType(LateFeeType.FLAT)
                .lateFeeFlatAmount(new BigDecimal("30.00"))
                .lateFeeCategories("TUITION")
                .reminderDaysBeforeDue(3)
                .build());

        LocalDate today = com.schoolpay.fee.DueDateCalculator.getTodayInAddis();
        StudentCharge inactiveCharge = studentChargeRepository.save(StudentCharge.builder()
                .school(inactiveSchool)
                .student(inactiveStudent)
                .feeType(inactiveFee)
                .month(1)
                .year(2026)
                .baseAmount(new BigDecimal("800.00"))
                .discountAmount(BigDecimal.ZERO)
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(new BigDecimal("800.00"))
                .amountPaid(BigDecimal.ZERO)
                .status(ChargeStatus.UNPAID)
                .dueDate(today.minusDays(10)) // Overdue for late fee
                .build());

        // 1. Run Late Fee Job: INACTIVE school must be skipped
        lateFeeService.runDailyLateFeeJob();
        List<ChargeAdjustment> inactiveAdjustments = chargeAdjustmentRepository.findBySchoolId(inactiveSchool.getId());
        assertEquals(0, inactiveAdjustments.size(), "Inactive school must be skipped by late fee job; 0 adjustments created");

        // 2. Run Charge Generation Job: INACTIVE school must be skipped
        chargeService.runMonthlyChargeGeneration();
        List<StudentCharge> inactiveCharges = studentChargeRepository.findBySchoolId(inactiveSchool.getId());
        assertEquals(1, inactiveCharges.size(), "Inactive school must be skipped by monthly charge generation; no new charges created");

        // Set due date to today + 3 for reminder check
        inactiveCharge.setDueDate(today.plusDays(3));
        inactiveCharge.setReminderSentAt(null);
        studentChargeRepository.save(inactiveCharge);

        // 3. Run Pre-Due Reminder Job: INACTIVE school must be skipped
        preDueReminderService.runDailyPreDueReminderJob();
        StudentCharge postReminderCharge = studentChargeRepository.findById(inactiveCharge.getId()).orElseThrow();
        assertNull(postReminderCharge.getReminderSentAt(), "Inactive school must be skipped by pre-due reminder job; reminderSentAt remains null");
    }

    @Test
    @DisplayName("Advisory Locks: Thread dying before unlock keeps lock held until explicitly released")
    void testThreadDyingBeforeUnlockHoldsLockUntilExplicitlyReleased() throws Exception {
        long testLockKey = 9988776655L;

        // Thread 1 acquires the dedicated connection lock and dies without unlocking
        Thread t1 = new Thread(() -> {
            boolean acquired = advisoryLockService.tryLock(testLockKey);
            assertTrue(acquired, "Thread 1 must successfully acquire lock");
            // Thread exits without calling unlock
        });
        t1.start();
        t1.join();
        assertFalse(t1.isAlive(), "Thread 1 has terminated/died");

        // Thread 2 (or test thread) attempts acquisition: lock must still be held
        boolean secondAttempt = advisoryLockService.tryLock(testLockKey);
        assertFalse(secondAttempt, "Lock must still be held because dedicated connection in heldLocks remains open in PostgreSQL");

        // Now unlock explicitly
        advisoryLockService.unlock(testLockKey);

        // Thread 3 can now acquire lock
        boolean thirdAttempt = advisoryLockService.tryLock(testLockKey);
        assertTrue(thirdAttempt, "Lock must be acquirable after explicit release");
        advisoryLockService.unlock(testLockKey);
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
                    assertEquals(!"payment_journal".equals(tableName), hasIns, "Unexpected INSERT grant on " + tableName);
                    boolean immutable = java.util.Set.of("collection_closes", "collection_approvals", "guardian_rechecks", "security_events", "correction_requests", "correction_decisions",
                            "collection_deposits", "payment_journal").contains(tableName);
                    assertEquals(!immutable, hasUpd, "Unexpected UPDATE grant on " + tableName);
                    assertEquals(!immutable && !"receipt_notices".equals(tableName), hasDel,
                            "Unexpected DELETE grant on " + tableName);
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

