package com.schoolpay.fee;

import com.schoolpay.AbstractPostgresIT;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.service.PaymentAmountResolver;
import com.schoolpay.service.PaymentAmountResolver.PaymentAmountQuote;
import com.schoolpay.service.PlatformFeeLedgerService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.Statement;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

public class PlatformFeeIT extends AbstractPostgresIT {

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
    private SchoolPaymentSettingsRepository schoolPaymentSettingsRepository;

    @Autowired
    private SchoolFeeSettingsRepository schoolFeeSettingsRepository;

    @Autowired
    private PlatformFeeLedgerRepository platformFeeLedgerRepository;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private PaymentAmountResolver paymentAmountResolver;

    @Autowired
    private PlatformFeeLedgerService platformFeeLedgerService;

    private School school;
    private Student student;
    private FeeType ftTuition;

    @BeforeEach
    void setUp() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {
            stmt.execute("TRUNCATE TABLE payments, platform_fee_ledger, charge_adjustments, student_charges, student_discounts, school_fee_settings, school_payment_settings, students, fee_types, subscriptions, notifications, reminder_logs, audit_logs, import_jobs, admins, schools, parents RESTART IDENTITY CASCADE");
        }

        school = schoolRepository.save(School.builder()
                .name("Platform Fee Test School")
                .phone("0933445566")
                .subscriptionStatus("ACTIVE")
                .build());

        student = studentRepository.save(Student.builder()
                .school(school)
                .fullName("Dawit Fee")
                .grade("Grade 11")
                .parentName("Parent Fee")
                .parentPhone("0933445566")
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

        schoolPaymentSettingsRepository.save(SchoolPaymentSettings.builder()
                .school(school)
                .dueDatesEnabled(false)
                .build());
    }

    @Test
    @DisplayName("ADDED_TO_PARENT: Platform fee added on top of principal, mode ADDED_TO_PARENT recorded in ledger")
    void testPlatformFeeAddedToParent() {
        // Configure 2% + 5 ETB flat, ADDED_TO_PARENT
        schoolFeeSettingsRepository.save(SchoolFeeSettings.builder()
                .school(school)
                .platformFeeMode(PlatformFeeMode.ADDED_TO_PARENT)
                .feePercent(new BigDecimal("2.00"))
                .feeFlatAmount(new BigDecimal("5.00"))
                .feeMinAmount(BigDecimal.ZERO)
                .feeMaxAmount(new BigDecimal("100.00"))
                .build());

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
                .build());

        // Resolve quote for 1000 ETB
        PaymentAmountQuote quote = paymentAmountResolver.resolveQuote(
                charge, new BigDecimal("1000.00"), school.getId(), "TELEBIRR", LocalDate.now());

        // 2% of 1000 = 20 + 5 flat = 25 ETB fee
        assertEquals(0, new BigDecimal("1000.00").compareTo(quote.getPrincipalAmount()));
        assertEquals(0, new BigDecimal("25.00").compareTo(quote.getPlatformFeeAmount()));
        assertEquals(0, new BigDecimal("1025.00").compareTo(quote.getGrossAmount()));
        assertEquals("ADDED_TO_PARENT", quote.getFeeModeSnapshot());

        Payment payment = paymentRepository.save(Payment.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .charge(charge)
                .amount(quote.getPrincipalAmount())
                .platformFeeAmount(quote.getPlatformFeeAmount())
                .grossAmount(quote.getGrossAmount())
                .feeModeSnapshot(quote.getFeeModeSnapshot())
                .feePercentSnapshot(quote.getFeePercentSnapshot())
                .feeFlatSnapshot(quote.getFeeFlatSnapshot())
                .status("PAID")
                .paymentMethod("TELEBIRR")
                .month(1)
                .year(2026)
                .txRef("TX_PLAT_001")
                .build());

        // Accrue ledger on PAID
        platformFeeLedgerService.recordAccruedFee(payment);

        Optional<PlatformFeeLedger> ledgerOpt = platformFeeLedgerRepository.findByPaymentId(payment.getId());
        assertTrue(ledgerOpt.isPresent(), "Ledger row must exist");
        PlatformFeeLedger ledger = ledgerOpt.get();
        assertEquals(0, new BigDecimal("25.00").compareTo(ledger.getFeeAmount()));
        assertEquals(PlatformFeeMode.ADDED_TO_PARENT, ledger.getMode());
        assertEquals(PlatformFeeStatus.ACCRUED, ledger.getStatus());
        assertEquals(0, new BigDecimal("1025.00").compareTo(payment.getGrossAmount()));
    }

    @Test
    @DisplayName("DEDUCTED_FROM_SCHOOL: Gross amount equals principal, mode DEDUCTED_FROM_SCHOOL recorded in ledger")
    void testPlatformFeeDeductedFromSchool() {
        // Configure 1.5% fee, DEDUCTED_FROM_SCHOOL
        schoolFeeSettingsRepository.save(SchoolFeeSettings.builder()
                .school(school)
                .platformFeeMode(PlatformFeeMode.DEDUCTED_FROM_SCHOOL)
                .feePercent(new BigDecimal("1.50"))
                .feeFlatAmount(BigDecimal.ZERO)
                .build());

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
                .build());

        PaymentAmountQuote quote = paymentAmountResolver.resolveQuote(
                charge, new BigDecimal("1000.00"), school.getId(), "CBE", LocalDate.now());

        // 1.5% of 1000 = 15 ETB fee. Parent pays 1000. Gross = 1000.
        assertEquals(0, new BigDecimal("1000.00").compareTo(quote.getPrincipalAmount()));
        assertEquals(0, new BigDecimal("15.00").compareTo(quote.getPlatformFeeAmount()));
        assertEquals(0, new BigDecimal("1000.00").compareTo(quote.getGrossAmount()));
        assertEquals("DEDUCTED_FROM_SCHOOL", quote.getFeeModeSnapshot());

        Payment payment = paymentRepository.save(Payment.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .charge(charge)
                .amount(quote.getPrincipalAmount())
                .platformFeeAmount(quote.getPlatformFeeAmount())
                .grossAmount(quote.getGrossAmount())
                .feeModeSnapshot(quote.getFeeModeSnapshot())
                .feePercentSnapshot(quote.getFeePercentSnapshot())
                .feeFlatSnapshot(quote.getFeeFlatSnapshot())
                .status("PAID")
                .paymentMethod("CBE")
                .month(1)
                .year(2026)
                .txRef("TX_PLAT_002")
                .build());

        platformFeeLedgerService.recordAccruedFee(payment);

        PlatformFeeLedger ledger = platformFeeLedgerRepository.findByPaymentId(payment.getId()).orElseThrow();
        assertEquals(0, new BigDecimal("15.00").compareTo(ledger.getFeeAmount()));
        assertEquals(PlatformFeeMode.DEDUCTED_FROM_SCHOOL, ledger.getMode());
        assertEquals(PlatformFeeStatus.ACCRUED, ledger.getStatus());
        assertEquals(0, new BigDecimal("1000.00").compareTo(payment.getGrossAmount()));
    }

    @Test
    @DisplayName("Void ledger on refund: When payment is refunded, ledger entry status becomes VOIDED")
    void testVoidLedgerOnRefund() {
        schoolFeeSettingsRepository.save(SchoolFeeSettings.builder()
                .school(school)
                .platformFeeMode(PlatformFeeMode.ADDED_TO_PARENT)
                .feePercent(new BigDecimal("2.00"))
                .feeFlatAmount(BigDecimal.ZERO)
                .build());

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
                .build());

        Payment payment = paymentRepository.save(Payment.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .charge(charge)
                .amount(new BigDecimal("1000.00"))
                .platformFeeAmount(new BigDecimal("20.00"))
                .grossAmount(new BigDecimal("1020.00"))
                .feeModeSnapshot("ADDED_TO_PARENT")
                .status("PAID")
                .paymentMethod("TELEBIRR")
                .month(1)
                .year(2026)
                .paidAt(LocalDateTime.now())
                .txRef("TX_PLAT_003")
                .build());

        platformFeeLedgerService.recordAccruedFee(payment);
        assertEquals(PlatformFeeStatus.ACCRUED, platformFeeLedgerRepository.findByPaymentId(payment.getId()).get().getStatus());

        // Void via service
        platformFeeLedgerService.voidFee(payment);

        PlatformFeeLedger ledger = platformFeeLedgerRepository.findByPaymentId(payment.getId()).orElseThrow();
        assertEquals(PlatformFeeStatus.VOIDED, ledger.getStatus());
        assertNotNull(ledger.getVoidedAt());
    }

    @Test
    @DisplayName("CASH payment: Platform fee is always 0.00 regardless of school fee settings")
    void testCashPaymentZeroPlatformFee() {
        schoolFeeSettingsRepository.save(SchoolFeeSettings.builder()
                .school(school)
                .platformFeeMode(PlatformFeeMode.ADDED_TO_PARENT)
                .feePercent(new BigDecimal("5.00"))
                .feeFlatAmount(new BigDecimal("10.00"))
                .build());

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
                .build());

        PaymentAmountQuote quote = paymentAmountResolver.resolveQuote(
                charge, new BigDecimal("1000.00"), school.getId(), "CASH", LocalDate.now());

        assertEquals(0, BigDecimal.ZERO.compareTo(quote.getPlatformFeeAmount()), "CASH payments must have 0 platform fee");
        assertEquals(0, new BigDecimal("1000.00").compareTo(quote.getGrossAmount()));
    }
}
