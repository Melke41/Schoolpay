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
}
