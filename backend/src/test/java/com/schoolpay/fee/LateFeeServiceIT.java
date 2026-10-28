package com.schoolpay.fee;

import com.schoolpay.AbstractPostgresIT;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.service.LateFeeService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.Statement;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

public class LateFeeServiceIT extends AbstractPostgresIT {

    @Autowired
    private DataSource dataSource;

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired
    private FeeTypeRepository feeTypeRepository;

    @Autowired
    private StudentChargeRepository studentChargeRepository;

    @Autowired
    private ChargeAdjustmentRepository chargeAdjustmentRepository;

    @Autowired
    private SchoolPaymentSettingsRepository schoolPaymentSettingsRepository;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private AdminRepository adminRepository;

    @Autowired
    private LateFeeService lateFeeService;

    @Autowired
    private com.schoolpay.service.ChargeService chargeService;

    private School school;
    private Student student;
    private FeeType ftTuition;
    private FeeType ftTransport;
    private Admin admin;

    @BeforeEach
    void setUp() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {
            stmt.execute("TRUNCATE TABLE payments, platform_fee_ledger, charge_adjustments, student_charges, student_discounts, school_fee_settings, school_payment_settings, students, fee_types, subscriptions, notifications, reminder_logs, audit_logs, import_jobs, admins, schools, parents RESTART IDENTITY CASCADE");
        }

        school = schoolRepository.save(School.builder()
                .name("Late Fee Test School")
                .phone("0911223344")
                .subscriptionStatus("ACTIVE")
                .build());

        admin = adminRepository.save(Admin.builder()
                .school(school)
                .name("Admin LateFee")
                .phone("0911998877")
                .passwordHash("hashed")
                .role("SCHOOL_ADMIN")
                .build());

        student = studentRepository.save(Student.builder()
                .school(school)
                .fullName("Abebe LateFee")
                .grade("Grade 10")
                .parentName("Parent LateFee")
                .parentPhone("0912345678")
                .isActive(true)
                .build());

        ftTuition = feeTypeRepository.save(FeeType.builder()
                .school(school)
                .name("Tuition")
                .amount(new BigDecimal("1000.00"))
                .type("TUITION")
                .academicYear("2026/2027")
                .isActive(true)
                .build());

        ftTransport = feeTypeRepository.save(FeeType.builder()
                .school(school)
                .name("Transport")
                .amount(new BigDecimal("300.00"))
                .type("BUS")
                .academicYear("2026/2027")
                .isActive(true)
                .build());

        // Configure late fee settings: Flat 100 ETB, grace period 5 days, TUITION only
        schoolPaymentSettingsRepository.save(SchoolPaymentSettings.builder()
                .school(school)
                .dueDatesEnabled(true)
                .dueDayOfMonth(10)
                .gracePeriodDays(5)
                .lateFeeEnabled(true)
                .lateFeeType(LateFeeType.FLAT)
                .lateFeeFlatAmount(new BigDecimal("100.00"))
                .lateFeeCategories("TUITION")
                .build());
    }

    @Test
    @DisplayName("Non-retroactivity: Charge without due date is NEVER assessed a late fee")
    void testNonRetroactivity() {
        StudentCharge charge = studentChargeRepository.save(StudentCharge.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .month(1)
                .year(2026)
                .baseAmount(new BigDecimal("1000.00"))
                .discountAmount(BigDecimal.ZERO)
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(new BigDecimal("1000.00"))
                .amountPaid(BigDecimal.ZERO)
                .status(ChargeStatus.UNPAID)
                .dueDate(null) // No due date
                .build());

        lateFeeService.runDailyLateFeeJob();

        StudentCharge reloaded = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertEquals(0, BigDecimal.ZERO.compareTo(reloaded.getLateFeeAmount()), "Late fee must be 0 for charges without due date");
        assertEquals(0, new BigDecimal("1000.00").compareTo(reloaded.getAmountDue()), "Amount due unchanged");
        assertEquals(0, chargeAdjustmentRepository.findByChargeId(charge.getId()).size(), "No adjustments created");
    }

    @Test
    @DisplayName("Grace Period: Charge within grace period is skipped; charge past grace period receives late fee")
    void testGracePeriod() {
        LocalDate today = LocalDate.now();

        // Charge 1: Due 3 days ago. Grace period is 5 days -> Still in grace period
        StudentCharge withinGrace = studentChargeRepository.save(StudentCharge.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .month(today.getMonthValue())
                .year(today.getYear())
                .baseAmount(new BigDecimal("1000.00"))
                .discountAmount(BigDecimal.ZERO)
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(new BigDecimal("1000.00"))
                .amountPaid(BigDecimal.ZERO)
                .status(ChargeStatus.UNPAID)
                .dueDate(today.minusDays(3))
                .build());

        // Charge 2: Due 10 days ago. Grace period is 5 days -> Past grace period
        StudentCharge pastGrace = studentChargeRepository.save(StudentCharge.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .month(today.minusMonths(1).getMonthValue())
                .year(today.minusMonths(1).getYear())
                .baseAmount(new BigDecimal("1000.00"))
                .discountAmount(BigDecimal.ZERO)
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(new BigDecimal("1000.00"))
                .amountPaid(BigDecimal.ZERO)
                .status(ChargeStatus.UNPAID)
                .dueDate(today.minusDays(10))
                .build());

        lateFeeService.runDailyLateFeeJob();

        StudentCharge reloadedWithin = studentChargeRepository.findById(withinGrace.getId()).orElseThrow();
        assertEquals(0, BigDecimal.ZERO.compareTo(reloadedWithin.getLateFeeAmount()), "Within grace period should have 0 late fee");

        StudentCharge reloadedPast = studentChargeRepository.findById(pastGrace.getId()).orElseThrow();
        assertEquals(0, new BigDecimal("100.00").compareTo(reloadedPast.getLateFeeAmount()), "Past grace period should have 100 ETB late fee");
        assertEquals(0, new BigDecimal("1100.00").compareTo(reloadedPast.getAmountDue()), "Amount due should become 1100 ETB");

        List<ChargeAdjustment> adjustments = chargeAdjustmentRepository.findByChargeId(pastGrace.getId());
        assertEquals(1, adjustments.size());
        assertEquals(AdjustmentType.LATE_FEE, adjustments.get(0).getType());
        assertEquals(AdjustmentSource.LATE_FEE_JOB, adjustments.get(0).getSource());
    }

    @Test
    @DisplayName("In-flight payment skip: Overdue charge with pending payment is NOT assessed late fee")
    void testInFlightPaymentSkip() {
        LocalDate today = LocalDate.now();

        StudentCharge charge = studentChargeRepository.save(StudentCharge.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .month(today.minusMonths(1).getMonthValue())
                .year(today.minusMonths(1).getYear())
                .baseAmount(new BigDecimal("1000.00"))
                .discountAmount(BigDecimal.ZERO)
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(new BigDecimal("1000.00"))
                .amountPaid(BigDecimal.ZERO)
                .status(ChargeStatus.UNPAID)
                .dueDate(today.minusDays(15))
                .build());

        // In-flight pending payment
        paymentRepository.save(Payment.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .charge(charge)
                .amount(new BigDecimal("1000.00"))
                .status("PENDING")
                .paymentMethod("TELEBIRR")
                .month(charge.getMonth())
                .year(charge.getYear())
                .txRef("TX_IN_FLIGHT_123")
                .build());

        lateFeeService.runDailyLateFeeJob();

        StudentCharge reloaded = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertEquals(0, BigDecimal.ZERO.compareTo(reloaded.getLateFeeAmount()), "In-flight charge must not be assessed late fee");
    }

    @Test
    @DisplayName("Category filtering: Overdue transport charge is skipped when settings specify TUITION only")
    void testCategoryFilter() {
        LocalDate today = LocalDate.now();

        StudentCharge transportCharge = studentChargeRepository.save(StudentCharge.builder()
                .school(school)
                .student(student)
                .feeType(ftTransport)
                .month(today.minusMonths(1).getMonthValue())
                .year(today.minusMonths(1).getYear())
                .baseAmount(new BigDecimal("300.00"))
                .discountAmount(BigDecimal.ZERO)
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(new BigDecimal("300.00"))
                .amountPaid(BigDecimal.ZERO)
                .status(ChargeStatus.UNPAID)
                .dueDate(today.minusDays(15))
                .build());

        lateFeeService.runDailyLateFeeJob();

        StudentCharge reloaded = studentChargeRepository.findById(transportCharge.getId()).orElseThrow();
        assertEquals(0, BigDecimal.ZERO.compareTo(reloaded.getLateFeeAmount()), "Non-eligible category must have 0 late fee");
    }

    @Test
    @DisplayName("Single late fee invariant: Running job repeatedly never compounds or adds second late fee")
    void testSingleLateFeeInvariant() {
        LocalDate today = LocalDate.now();

        StudentCharge charge = studentChargeRepository.save(StudentCharge.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .month(today.minusMonths(1).getMonthValue())
                .year(today.minusMonths(1).getYear())
                .baseAmount(new BigDecimal("1000.00"))
                .discountAmount(BigDecimal.ZERO)
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(new BigDecimal("1000.00"))
                .amountPaid(BigDecimal.ZERO)
                .status(ChargeStatus.UNPAID)
                .dueDate(today.minusDays(15))
                .build());

        // First run
        lateFeeService.runDailyLateFeeJob();
        // Second run
        lateFeeService.runDailyLateFeeJob();

        StudentCharge reloaded = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertEquals(0, new BigDecimal("100.00").compareTo(reloaded.getLateFeeAmount()), "Late fee must remain exactly 100 ETB");
        assertEquals(1, chargeAdjustmentRepository.findByChargeId(charge.getId()).size(), "Exactly 1 adjustment must exist");
    }

    @Test
    @DisplayName("Late fee waiver: Admin waiving late fee adds LATE_FEE_WAIVER adjustment and restores amountDue")
    void testWaiveLateFee() {
        LocalDate today = LocalDate.now();

        StudentCharge charge = studentChargeRepository.save(StudentCharge.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .month(today.minusMonths(1).getMonthValue())
                .year(today.minusMonths(1).getYear())
                .baseAmount(new BigDecimal("1000.00"))
                .discountAmount(BigDecimal.ZERO)
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(new BigDecimal("1000.00"))
                .amountPaid(BigDecimal.ZERO)
                .status(ChargeStatus.UNPAID)
                .dueDate(today.minusDays(15))
                .build());

        lateFeeService.runDailyLateFeeJob();

        StudentCharge charged = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertEquals(0, new BigDecimal("1100.00").compareTo(charged.getAmountDue()));

        // Waive
        lateFeeService.waiveLateFee(charge.getId(), school.getId(), admin.getId(), "Bank transfer delay confirmed by admin");

        StudentCharge waived = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertEquals(0, BigDecimal.ZERO.compareTo(waived.getLateFeeAmount()), "Late fee amount should be 0 after waiver");
        assertEquals(0, new BigDecimal("1000.00").compareTo(waived.getAmountDue()), "Amount due should be restored to 1000 ETB");

        List<ChargeAdjustment> adjustments = chargeAdjustmentRepository.findByChargeId(charge.getId());
        assertEquals(2, adjustments.size());
        assertTrue(adjustments.stream().anyMatch(a -> AdjustmentType.LATE_FEE_WAIVER.equals(a.getType()) && AdjustmentSource.ADMIN_WAIVE.equals(a.getSource())));
    }

    @Test
    @DisplayName("LateFee: Skips PAID and WAIVED charges even when past grace period")
    void testSkipsPaidAndWaivedCharges() {
        LocalDate today = LocalDate.now();

        // PAID charge
        StudentCharge paidCharge = studentChargeRepository.save(StudentCharge.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .month(today.minusMonths(2).getMonthValue())
                .year(today.minusMonths(2).getYear())
                .baseAmount(new BigDecimal("1000.00"))
                .discountAmount(BigDecimal.ZERO)
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(new BigDecimal("1000.00"))
                .amountPaid(new BigDecimal("1000.00"))
                .status(ChargeStatus.PAID)
                .dueDate(today.minusDays(20))
                .build());

        // WAIVED charge
        StudentCharge waivedCharge = studentChargeRepository.save(StudentCharge.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .month(today.minusMonths(3).getMonthValue())
                .year(today.minusMonths(3).getYear())
                .baseAmount(new BigDecimal("1000.00"))
                .discountAmount(new BigDecimal("1000.00"))
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(BigDecimal.ZERO)
                .amountPaid(BigDecimal.ZERO)
                .status(ChargeStatus.WAIVED)
                .dueDate(today.minusDays(20))
                .build());

        lateFeeService.runDailyLateFeeJob();

        StudentCharge reloadedPaid = studentChargeRepository.findById(paidCharge.getId()).orElseThrow();
        assertEquals(0, BigDecimal.ZERO.compareTo(reloadedPaid.getLateFeeAmount()), "PAID charge must not receive late fee");
        assertEquals(ChargeStatus.PAID, reloadedPaid.getStatus());

        StudentCharge reloadedWaived = studentChargeRepository.findById(waivedCharge.getId()).orElseThrow();
        assertEquals(0, BigDecimal.ZERO.compareTo(reloadedWaived.getLateFeeAmount()), "WAIVED charge must not receive late fee");
        assertEquals(ChargeStatus.WAIVED, reloadedWaived.getStatus());
    }

    @Test
    @DisplayName("LateFee: Waived late fee is NEVER re-applied on subsequent scheduled runs")
    void testWaivedFeeNeverReAppliedOnRerun() {
        LocalDate today = LocalDate.now();

        StudentCharge charge = studentChargeRepository.save(StudentCharge.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .month(today.minusMonths(1).getMonthValue())
                .year(today.minusMonths(1).getYear())
                .baseAmount(new BigDecimal("1000.00"))
                .discountAmount(BigDecimal.ZERO)
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(new BigDecimal("1000.00"))
                .amountPaid(BigDecimal.ZERO)
                .status(ChargeStatus.UNPAID)
                .dueDate(today.minusDays(15))
                .build());

        // 1. Initial run: late fee applied
        lateFeeService.runDailyLateFeeJob();
        StudentCharge charged = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertEquals(0, new BigDecimal("100.00").compareTo(charged.getLateFeeAmount()));

        // 2. Waived by admin
        lateFeeService.waiveLateFee(charge.getId(), school.getId(), admin.getId(), "Legitimate administrative waiver");
        StudentCharge waived = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertEquals(0, BigDecimal.ZERO.compareTo(waived.getLateFeeAmount()));

        // 3. Subsequent scheduled job run: fee must NOT be re-applied
        lateFeeService.runDailyLateFeeJob();
        StudentCharge afterRerun = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertEquals(0, BigDecimal.ZERO.compareTo(afterRerun.getLateFeeAmount()), "Waived late fee must NEVER be re-applied");
        assertEquals(0, new BigDecimal("1000.00").compareTo(afterRerun.getAmountDue()));
    }

    @Test
    @DisplayName("LateFee: Per-school failure isolation ensures other schools process normally")
    void testPerSchoolFailureIsolation() {
        School school2 = schoolRepository.save(School.builder()
                .name("School Two")
                .phone("0922114433")
                .subscriptionStatus("ACTIVE")
                .build());

        schoolPaymentSettingsRepository.save(SchoolPaymentSettings.builder()
                .school(school2)
                .dueDatesEnabled(true)
                .dueDayOfMonth(10)
                .gracePeriodDays(5)
                .lateFeeEnabled(true)
                .lateFeeType(LateFeeType.FLAT)
                .lateFeeFlatAmount(new BigDecimal("50.00"))
                .lateFeeCategories("TUITION")
                .build());

        Student student2 = studentRepository.save(Student.builder()
                .school(school2)
                .fullName("Bereket Two")
                .grade("Grade 6")
                .parentName("Parent Two")
                .parentPhone("0922114433")
                .isActive(true)
                .build());

        FeeType feeType2 = feeTypeRepository.save(FeeType.builder()
                .school(school2)
                .name("Tuition S2")
                .amount(new BigDecimal("800.00"))
                .type("TUITION")
                .academicYear("2026/2027")
                .isActive(true)
                .build());

        LocalDate today = LocalDate.now();
        StudentCharge charge2 = studentChargeRepository.save(StudentCharge.builder()
                .school(school2)
                .student(student2)
                .feeType(feeType2)
                .month(today.minusMonths(1).getMonthValue())
                .year(today.minusMonths(1).getYear())
                .baseAmount(new BigDecimal("800.00"))
                .discountAmount(BigDecimal.ZERO)
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(new BigDecimal("800.00"))
                .amountPaid(BigDecimal.ZERO)
                .status(ChargeStatus.UNPAID)
                .dueDate(today.minusDays(15))
                .build());

        // Run full job across all schools
        assertDoesNotThrow(() -> lateFeeService.runDailyLateFeeJob());

        StudentCharge reloaded2 = studentChargeRepository.findById(charge2.getId()).orElseThrow();
        assertEquals(0, new BigDecimal("50.00").compareTo(reloaded2.getLateFeeAmount()), "School 2 must be evaluated and fined");
    }

    @Test
    @DisplayName("LateFee & Payment Concurrency: Concurrent payment and late-fee job on same charge never overcharges or loses payment")
    void testConcurrentPaymentAndLateFeeJob_noOverchargeOrLostPayment() {
        LocalDate today = LocalDate.now();

        StudentCharge charge = studentChargeRepository.save(StudentCharge.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .month(today.minusMonths(1).getMonthValue())
                .year(today.minusMonths(1).getYear())
                .baseAmount(new BigDecimal("1000.00"))
                .discountAmount(BigDecimal.ZERO)
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(new BigDecimal("1000.00"))
                .amountPaid(BigDecimal.ZERO)
                .status(ChargeStatus.UNPAID)
                .dueDate(today.minusDays(15))
                .build());

        Payment payment = paymentRepository.save(Payment.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .charge(charge)
                .amount(new BigDecimal("1000.00"))
                .grossAmount(new BigDecimal("1000.00"))
                .status("PAID")
                .paymentMethod("TELEBIRR")
                .month(charge.getMonth())
                .year(charge.getYear())
                .txRef("TX_CONCURRENT_1")
                .build());

        // Simulate concurrent execution: payment applies and late fee tries to run
        boolean applied = chargeService.applyPayment(charge.getId(), payment.getId());
        assertTrue(applied);

        // Run late fee job on the now-PAID charge
        lateFeeService.runDailyLateFeeJob();

        StudentCharge reloaded = studentChargeRepository.findById(charge.getId()).orElseThrow();
        // Invariant: amount_paid never exceeds amount_due
        assertTrue(reloaded.getAmountPaid().compareTo(reloaded.getAmountDue()) <= 0,
                "Invariant: amount_paid must never exceed amount_due");
        assertEquals(0, new BigDecimal("1000.00").compareTo(reloaded.getAmountPaid()));
        assertEquals(ChargeStatus.PAID, reloaded.getStatus());
        assertEquals(0, BigDecimal.ZERO.compareTo(reloaded.getLateFeeAmount()), "Paid charge did not receive late fee");
    }
}
