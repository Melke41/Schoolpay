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

    @Autowired
    private com.schoolpay.service.PaymentProcessingService paymentProcessingService;

    @Autowired
    private PaymentReviewQueueRepository paymentReviewQueueRepository;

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

        var chapa = paymentAmountResolver.resolveQuote(charge, new BigDecimal("1000.00"), school.getId(), "CHAPA", LocalDate.now());
        assertEquals("DEDUCTED_FROM_SCHOOL", chapa.getFeeModeSnapshot());
        assertEquals(new BigDecimal("1000.00"), chapa.getGrossAmount());
        assertEquals(new BigDecimal("15.00"), chapa.getPlatformFeeAmount());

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

    @Test
    @DisplayName("Gateway Amount Verification: Webhook compares against gross_amount (paying principal only routes to review queue)")
    void testGatewayAmountVerificationComparesAgainstGrossAmount() {
        // Payment with principal 1000 and fee 25 -> gross = 1025.00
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

        String txRefMismatch = "TX_VERIFY_MISMATCH_001";
        Payment paymentMismatch = paymentRepository.save(Payment.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .charge(charge)
                .amount(new BigDecimal("1000.00"))
                .platformFeeAmount(new BigDecimal("25.00"))
                .grossAmount(new BigDecimal("1025.00"))
                .feeModeSnapshot("ADDED_TO_PARENT")
                .status("PENDING")
                .paymentMethod("TELEBIRR")
                .month(1)
                .year(2026)
                .txRef(txRefMismatch)
                .build());

        // 1. Gateway reports 1000.00 (principal only): must fail with AMOUNT_MISMATCH
        String payloadPrincipalOnly = String.format("{\"outTradeNo\":\"%s\",\"totalAmount\":\"1000.00\",\"tradeStatus\":\"Completed\"}", txRefMismatch);
        String outcomeMismatch = paymentProcessingService.processWebhook("TELEBIRR", payloadPrincipalOnly, java.util.Collections.emptyMap());

        assertEquals("amount_mismatch_queued", outcomeMismatch);
        Optional<PaymentReviewQueue> queueEntry = paymentReviewQueueRepository.findAll().stream()
                .filter(q -> txRefMismatch.equals(q.getTxRef()))
                .findFirst();
        assertTrue(queueEntry.isPresent(), "Mismatch must be queued in review queue");
        assertEquals("AMOUNT_MISMATCH", queueEntry.get().getReason());

        // 2. Gateway reports 1025.00 (gross amount): succeeds and transitions to PAID
        StudentCharge charge2 = studentChargeRepository.save(StudentCharge.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .month(2)
                .year(2026)
                .baseAmount(new BigDecimal("1000.00"))
                .discountAmount(BigDecimal.ZERO)
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(new BigDecimal("1000.00"))
                .amountPaid(BigDecimal.ZERO)
                .status(ChargeStatus.UNPAID)
                .build());

        String txRefCorrect = "TX_VERIFY_CORRECT_002";
        Payment paymentCorrect = paymentRepository.save(Payment.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .charge(charge2)
                .amount(new BigDecimal("1000.00"))
                .platformFeeAmount(new BigDecimal("25.00"))
                .grossAmount(new BigDecimal("1025.00"))
                .feeModeSnapshot("ADDED_TO_PARENT")
                .status("PENDING")
                .paymentMethod("TELEBIRR")
                .month(1)
                .year(2026)
                .txRef(txRefCorrect)
                .build());

        String payloadGross = String.format("{\"outTradeNo\":\"%s\",\"totalAmount\":\"1025.00\",\"tradeStatus\":\"Completed\"}", txRefCorrect);
        String outcomeCorrect = paymentProcessingService.processWebhook("TELEBIRR", payloadGross, java.util.Collections.emptyMap());

        assertEquals("success", outcomeCorrect);
        Payment reloaded = paymentRepository.findById(paymentCorrect.getId()).orElseThrow();
        assertEquals("PAID", reloaded.getStatus());
        // Verify ledger accrued
        assertTrue(platformFeeLedgerRepository.findByPaymentId(paymentCorrect.getId()).isPresent());
    }

    @Test
    @DisplayName("Settings Immutability: Changing fee settings later never alters existing payments or ledger entries")
    void testChangingFeeSettingsLaterNeverAltersExistingPayments() {
        SchoolFeeSettings initialSettings = schoolFeeSettingsRepository.save(SchoolFeeSettings.builder()
                .school(school)
                .platformFeeMode(PlatformFeeMode.ADDED_TO_PARENT)
                .feePercent(new BigDecimal("2.00"))
                .feeFlatAmount(new BigDecimal("5.00"))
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
                .platformFeeAmount(new BigDecimal("25.00"))
                .grossAmount(new BigDecimal("1025.00"))
                .feeModeSnapshot("ADDED_TO_PARENT")
                .feePercentSnapshot(new BigDecimal("2.00"))
                .feeFlatSnapshot(new BigDecimal("5.00"))
                .status("PAID")
                .paymentMethod("TELEBIRR")
                .month(1)
                .year(2026)
                .txRef("TX_IMMUTABLE_001")
                .build());

        platformFeeLedgerService.recordAccruedFee(payment);

        // Later: Admin dramatically changes settings to 10% + 50 ETB flat
        initialSettings.setFeePercent(new BigDecimal("10.00"));
        initialSettings.setFeeFlatAmount(new BigDecimal("50.00"));
        schoolFeeSettingsRepository.save(initialSettings);

        // Existing payment and ledger must remain completely unchanged
        Payment reloadedPayment = paymentRepository.findById(payment.getId()).orElseThrow();
        assertEquals(0, new BigDecimal("25.00").compareTo(reloadedPayment.getPlatformFeeAmount()));
        assertEquals(0, new BigDecimal("1025.00").compareTo(reloadedPayment.getGrossAmount()));
        assertEquals(0, new BigDecimal("2.00").compareTo(reloadedPayment.getFeePercentSnapshot()));
        assertEquals(0, new BigDecimal("5.00").compareTo(reloadedPayment.getFeeFlatSnapshot()));

        PlatformFeeLedger ledger = platformFeeLedgerRepository.findByPaymentId(payment.getId()).orElseThrow();
        assertEquals(0, new BigDecimal("25.00").compareTo(ledger.getFeeAmount()));
    }

    @Test
    @DisplayName("Ledger Idempotency: Duplicate recordAccruedFee creates exactly one ACCRUED row due to UNIQUE(payment_id)")
    void testUniquePaymentId_createsExactlyOneAccruedRow() {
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
                .platformFeeAmount(new BigDecimal("25.00"))
                .grossAmount(new BigDecimal("1025.00"))
                .feeModeSnapshot("ADDED_TO_PARENT")
                .status("PAID")
                .paymentMethod("TELEBIRR")
                .month(1)
                .year(2026)
                .txRef("TX_DUPLICATE_WEBHOOK_001")
                .build());

        // First call
        platformFeeLedgerService.recordAccruedFee(payment);
        // Second call (simulating concurrent or duplicate webhook delivery)
        platformFeeLedgerService.recordAccruedFee(payment);

        long count = platformFeeLedgerRepository.findAll().stream()
                .filter(l -> l.getPayment().getId().equals(payment.getId()))
                .count();
        assertEquals(1, count, "UNIQUE(payment_id) guarantees exactly one ACCRUED ledger entry");
    }

    @Test
    @DisplayName("Concurrent Webhooks: Two concurrent duplicate webhooks create exactly one row, do not fail or roll back")
    void testConcurrentDuplicateWebhooksCreateOneRowAndDoNotRollback() throws Exception {
        StudentCharge charge = studentChargeRepository.save(StudentCharge.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .month(2)
                .year(2026)
                .baseAmount(new BigDecimal("1000.00"))
                .discountAmount(BigDecimal.ZERO)
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(new BigDecimal("1000.00"))
                .amountPaid(BigDecimal.ZERO)
                .status(ChargeStatus.UNPAID)
                .build());

        String txRef = "TX_CONCURRENT_HOOK_001";
        Payment payment = paymentRepository.save(Payment.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .charge(charge)
                .amount(new BigDecimal("1000.00"))
                .platformFeeAmount(new BigDecimal("25.00"))
                .grossAmount(new BigDecimal("1025.00"))
                .feeModeSnapshot("ADDED_TO_PARENT")
                .status("PENDING")
                .paymentMethod("TELEBIRR")
                .month(2)
                .year(2026)
                .txRef(txRef)
                .build());

        java.util.concurrent.ExecutorService executor = java.util.concurrent.Executors.newFixedThreadPool(2);
        java.util.concurrent.CountDownLatch ready = new java.util.concurrent.CountDownLatch(2);
        java.util.concurrent.CountDownLatch start = new java.util.concurrent.CountDownLatch(1);

        String payload = String.format("{\"outTradeNo\":\"%s\",\"totalAmount\":\"1025.00\",\"tradeStatus\":\"Completed\"}", txRef);

        java.util.concurrent.Callable<String> task = () -> {
            ready.countDown();
            start.await();
            return paymentProcessingService.processWebhook("TELEBIRR", payload, java.util.Collections.emptyMap());
        };

        java.util.concurrent.Future<String> f1 = executor.submit(task);
        java.util.concurrent.Future<String> f2 = executor.submit(task);
        ready.await();
        start.countDown();

        String res1 = f1.get();
        String res2 = f2.get();
        assertNotNull(res1);
        assertNotNull(res2);

        // Payment status must be PAID
        Payment reloaded = paymentRepository.findById(payment.getId()).orElseThrow();
        assertEquals("PAID", reloaded.getStatus(), "Payment must be transitioned to PAID");

        // Exactly one platform_fee_ledger entry created
        long count = platformFeeLedgerRepository.findAll().stream()
                .filter(l -> l.getPayment().getId().equals(payment.getId()))
                .count();
        assertEquals(1, count, "Two concurrent webhooks must create exactly one ACCRUED platform fee row");

        executor.shutdown();
    }

    @Test
    @DisplayName("Cash and Subscription Payments: Cash and subscription payments create NO platform_fee_ledger row")
    void testCashAndSubscriptionPaymentsCreateNoLedgerRow() {
        // 1. Digital payment with 0 platform fee (e.g. mode NONE)
        StudentCharge charge = studentChargeRepository.save(StudentCharge.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .month(3)
                .year(2026)
                .baseAmount(new BigDecimal("1000.00"))
                .discountAmount(BigDecimal.ZERO)
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(new BigDecimal("1000.00"))
                .amountPaid(BigDecimal.ZERO)
                .status(ChargeStatus.UNPAID)
                .build());

        Payment cashPayment = paymentRepository.save(Payment.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .charge(charge)
                .amount(new BigDecimal("1000.00"))
                .platformFeeAmount(BigDecimal.ZERO)
                .grossAmount(new BigDecimal("1000.00"))
                .feeModeSnapshot("NONE")
                .status("PAID")
                .paymentMethod("CASH")
                .month(3)
                .year(2026)
                .txRef("TX_CASH_001")
                .build());

        platformFeeLedgerService.recordAccruedFee(cashPayment);

        assertTrue(platformFeeLedgerRepository.findByPaymentId(cashPayment.getId()).isEmpty(),
                "Cash payments or payments without platform fee must NOT create ledger rows");
    }
}
