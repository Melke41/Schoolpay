package com.schoolpay.fee;

import com.schoolpay.AbstractPostgresIT;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.service.ChargeService;
import com.schoolpay.service.PaymentAmountResolver;
import com.schoolpay.service.PaymentAmountResolver.PaymentAmountQuote;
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

public class EarlyPaymentDiscountIT extends AbstractPostgresIT {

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
    private PaymentAmountResolver paymentAmountResolver;

    @Autowired
    private ChargeService chargeService;

    @Autowired
    private com.schoolpay.service.PaymentService paymentService;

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
                .name("Early Discount School")
                .phone("0922334455")
                .subscriptionStatus("ACTIVE")
                .build());

        student = studentRepository.save(Student.builder()
                .school(school)
                .fullName("Sara Early")
                .grade("Grade 8")
                .parentName("Parent Early")
                .parentPhone("0922334455")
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

        // Configure early discount: 5% if paid >= 10 days before due date
        // Due day of month: 25th
        schoolPaymentSettingsRepository.save(SchoolPaymentSettings.builder()
                .school(school)
                .dueDatesEnabled(true)
                .dueDayOfMonth(25)
                .gracePeriodDays(0)
                .earlyDiscountEnabled(true)
                .earlyDiscountPercent(new BigDecimal("5.00"))
                .earlyDiscountDaysBeforeDue(10)
                .allowPartialPayments(true)
                .build());
    }

    @Test
    @DisplayName("Full payment before early discount cutoff: 5% discount credited atomically via EARLY_PAYMENT adjustment")
    void testEarlyDiscountFullPayment() {
        LocalDate today = LocalDate.now();
        // Due date: today + 15 days (cutoff is 10 days before due, so today is 15 days before due -> eligible)
        LocalDate dueDate = today.plusDays(15);

        StudentCharge charge = studentChargeRepository.save(StudentCharge.builder()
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
                .dueDate(dueDate)
                .build());

        // Resolve quote for full balance
        PaymentAmountQuote quote = paymentAmountResolver.resolveQuote(
                charge, null, school.getId(), "TELEBIRR", today);

        // 5% of 1000 = 50.00 ETB discount. Parent pays 950.00 ETB.
        assertEquals(0, new BigDecimal("50.00").compareTo(quote.getEarlyDiscountAmount()));
        assertEquals(0, new BigDecimal("950.00").compareTo(quote.getPrincipalAmount()));

        // Create and apply payment
        Payment payment = paymentRepository.save(Payment.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .charge(charge)
                .amount(quote.getPrincipalAmount())
                .earlyDiscountAmount(quote.getEarlyDiscountAmount())
                .platformFeeAmount(quote.getPlatformFeeAmount())
                .grossAmount(quote.getGrossAmount())
                .status("PAID")
                .paymentMethod("TELEBIRR")
                .month(charge.getMonth())
                .year(charge.getYear())
                .txRef("TX_EARLY_FULL_001")
                .build());

        boolean applied = chargeService.applyPayment(charge.getId(), payment.getId());
        assertTrue(applied, "Payment should apply successfully");

        // Verify charge state: discount increased by 50, amount_due updated to 950, amount_paid 950, status PAID
        StudentCharge reloaded = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertEquals(0, new BigDecimal("50.00").compareTo(reloaded.getDiscountAmount()), "Discount amount must be 50 ETB");
        assertEquals(0, new BigDecimal("950.00").compareTo(reloaded.getAmountDue()), "Amount due should be adjusted to 950 ETB");
        assertEquals(0, new BigDecimal("950.00").compareTo(reloaded.getAmountPaid()), "Amount paid should be 950 ETB");
        assertEquals(ChargeStatus.PAID, reloaded.getStatus());

        // Verify EARLY_PAYMENT adjustment exists
        List<ChargeAdjustment> adjustments = chargeAdjustmentRepository.findByChargeId(charge.getId());
        assertEquals(1, adjustments.size());
        assertEquals(AdjustmentType.DISCOUNT, adjustments.get(0).getType());
        assertEquals(AdjustmentSource.EARLY_PAYMENT, adjustments.get(0).getSource());
        assertEquals(0, new BigDecimal("50.00").compareTo(adjustments.get(0).getAmount()));
    }

    @Test
    @DisplayName("Partial payment: Early discount is NOT granted on partial payments")
    void testPartialPaymentNoEarlyDiscount() {
        LocalDate today = LocalDate.now();
        LocalDate dueDate = today.plusDays(15);

        StudentCharge charge = studentChargeRepository.save(StudentCharge.builder()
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
                .dueDate(dueDate)
                .build());

        // Parent requests partial payment of 400 ETB
        PaymentAmountQuote quote = paymentAmountResolver.resolveQuote(
                charge, new BigDecimal("400.00"), school.getId(), "TELEBIRR", today);

        assertEquals(0, BigDecimal.ZERO.compareTo(quote.getEarlyDiscountAmount()), "Early discount must be 0 for partial payment");
        assertEquals(0, new BigDecimal("400.00").compareTo(quote.getPrincipalAmount()));

        Payment payment = paymentRepository.save(Payment.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .charge(charge)
                .amount(quote.getPrincipalAmount())
                .earlyDiscountAmount(quote.getEarlyDiscountAmount())
                .platformFeeAmount(quote.getPlatformFeeAmount())
                .grossAmount(quote.getGrossAmount())
                .status("PAID")
                .paymentMethod("TELEBIRR")
                .month(charge.getMonth())
                .year(charge.getYear())
                .txRef("TX_EARLY_PARTIAL_002")
                .build());

        boolean applied = chargeService.applyPayment(charge.getId(), payment.getId());
        assertTrue(applied);

        StudentCharge reloaded = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertEquals(0, BigDecimal.ZERO.compareTo(reloaded.getDiscountAmount()), "Discount amount remains 0");
        assertEquals(0, new BigDecimal("400.00").compareTo(reloaded.getAmountPaid()), "Paid amount is 400 ETB");
        assertEquals(ChargeStatus.PARTIAL, reloaded.getStatus());
        assertEquals(0, chargeAdjustmentRepository.findByChargeId(charge.getId()).size(), "No adjustment created");
    }

    @Test
    @DisplayName("Payment after cutoff date: Early discount is NOT eligible")
    void testPaymentAfterCutoffNotEligible() {
        LocalDate today = LocalDate.now();
        // Due date: today + 5 days (cutoff is 10 days before due, so today is too late: 5 < 10)
        LocalDate dueDate = today.plusDays(5);

        StudentCharge charge = studentChargeRepository.save(StudentCharge.builder()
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
                .dueDate(dueDate)
                .build());

        PaymentAmountQuote quote = paymentAmountResolver.resolveQuote(
                charge, null, school.getId(), "TELEBIRR", today);

        assertEquals(0, BigDecimal.ZERO.compareTo(quote.getEarlyDiscountAmount()), "Early discount must be 0 past cutoff");
        assertEquals(0, new BigDecimal("1000.00").compareTo(quote.getPrincipalAmount()));
    }

    @Test
    @DisplayName("Cash Payment: Admin cash payment preview calculates early discount and shows itemized breakdown")
    void testAdminCashPaymentPreview() {
        LocalDate today = LocalDate.now();
        LocalDate dueDate = today.plusDays(15);

        StudentCharge charge = studentChargeRepository.save(StudentCharge.builder()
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
                .dueDate(dueDate)
                .build());

        com.schoolpay.dto.RecordCashPaymentRequest req = com.schoolpay.dto.RecordCashPaymentRequest.builder()
                .studentId(student.getId())
                .feeTypeId(ftTuition.getId())
                .month(charge.getMonth())
                .year(charge.getYear())
                .build();

        com.schoolpay.dto.CashPaymentPreviewResponse preview = paymentService.previewCashPayment(req, school.getId());

        assertNotNull(preview);
        assertEquals(student.getId(), preview.getStudentId());
        assertEquals(ftTuition.getId(), preview.getFeeTypeId());
        assertEquals(0, new BigDecimal("1000.00").compareTo(preview.getBaseAmount()));
        assertEquals(0, new BigDecimal("50.00").compareTo(preview.getEarlyDiscountAmount()), "Preview must calculate 5% discount");
        assertEquals(0, new BigDecimal("950.00").compareTo(preview.getPrincipalAmount()), "Principal must be 950.00");
        assertEquals(0, new BigDecimal("950.00").compareTo(preview.getGrossAmount()));
        assertTrue(preview.isEarlyDiscountApplied());
    }

    @Test
    @DisplayName("Confirmation: EXPIRED payment arriving via webhook routes to review queue (never silently honoured)")
    void testExpiredPaymentRoutesToReviewQueue() {
        LocalDate today = LocalDate.now();
        LocalDate dueDate = today.plusDays(15);

        StudentCharge charge = studentChargeRepository.save(StudentCharge.builder()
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
                .dueDate(dueDate)
                .build());

        String txRef = "TX_EXPIRED_EARLY_001";
        Payment payment = paymentRepository.save(Payment.builder()
                .school(school)
                .student(student)
                .feeType(ftTuition)
                .charge(charge)
                .amount(new BigDecimal("950.00"))
                .earlyDiscountAmount(new BigDecimal("50.00"))
                .grossAmount(new BigDecimal("950.00"))
                .status("EXPIRED")
                .paymentMethod("TELEBIRR")
                .month(charge.getMonth())
                .year(charge.getYear())
                .txRef(txRef)
                .build());

        String payload = String.format("{\"outTradeNo\":\"%s\",\"totalAmount\":\"950.00\",\"tradeStatus\":\"Completed\"}", txRef);
        String outcome = paymentProcessingService.processWebhook("TELEBIRR", payload, java.util.Collections.emptyMap());

        assertEquals("late_payment_queued", outcome);
        PaymentReviewQueue queueItem = paymentReviewQueueRepository.findAll().stream()
                .filter(q -> txRef.equals(q.getTxRef()))
                .findFirst().orElseThrow();
        assertEquals("LATE_PAYMENT", queueItem.getReason());

        // Verify charge status is still UNPAID and discount was NOT applied
        StudentCharge reloaded = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertEquals(ChargeStatus.UNPAID, reloaded.getStatus());
        assertEquals(0, BigDecimal.ZERO.compareTo(reloaded.getDiscountAmount()));
    }
}
