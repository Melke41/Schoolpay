package com.schoolpay.fee;

import com.schoolpay.AbstractPostgresIT;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.service.ChargeService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Connection;
import java.sql.Statement;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

public class PartialPaymentsIT extends AbstractPostgresIT {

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
    private PaymentRepository paymentRepository;

    @Autowired
    private PaymentReviewQueueRepository paymentReviewQueueRepository;

    @Autowired
    private SchoolPaymentSettingsRepository schoolPaymentSettingsRepository;

    @Autowired
    private ChargeService chargeService;

    @Autowired
    private PlatformTransactionManager transactionManager;

    private Long schoolId;
    private Long studentId;
    private Long feeTypeId;
    private StudentCharge charge;

    @BeforeEach
    void setUp() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {
            stmt.execute("TRUNCATE TABLE payments, payment_review_queue, charge_adjustments, student_charges, student_discounts, school_payment_settings, students, fee_types, schools RESTART IDENTITY CASCADE");
        }

        School school = schoolRepository.save(School.builder()
                .name("Partial Pay Academy")
                .phone("0911000111")
                .subscriptionStatus("ACTIVE")
                .build());
        schoolId = school.getId();

        schoolPaymentSettingsRepository.save(SchoolPaymentSettings.builder()
                .school(school)
                .allowPartialPayments(true)
                .minPartialAmount(new BigDecimal("100.00"))
                .siblingDiscountEnabled(false)
                .build());

        Student student = studentRepository.save(Student.builder()
                .school(school)
                .fullName("Abebe Bikila")
                .grade("Grade 5")
                .parentName("Bikila")
                .parentPhone("+251911223344")
                .isActive(true)
                .hasBus(false)
                .build());
        studentId = student.getId();

        FeeType feeType = feeTypeRepository.save(FeeType.builder()
                .school(school)
                .name("Grade 5 Tuition")
                .amount(new BigDecimal("1000.00"))
                .type("TUITION")
                .academicYear("2025/2026")
                .isActive(true)
                .build());
        feeTypeId = feeType.getId();

        charge = chargeService.ensureCharge(schoolId, studentId, feeTypeId, 10, 2026);
        assertNotNull(charge);
        assertEquals(new BigDecimal("1000.00"), charge.getAmountDue());
        assertEquals(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), charge.getAmountPaid());
        assertEquals(ChargeStatus.UNPAID, charge.getStatus());
    }

    @Test
    @DisplayName("Two concurrent 60% payments -> exactly one applied, one to review queue; amount_paid never exceeds amount_due")
    void testConcurrentOverpayments_oneAppliedOneToReviewQueue() throws Exception {
        BigDecimal paymentAmount = new BigDecimal("600.00"); // 60% of 1000

        Payment payment1 = paymentRepository.save(Payment.builder()
                .school(charge.getSchool())
                .student(charge.getStudent())
                .feeType(charge.getFeeType())
                .charge(charge)
                .amount(paymentAmount)
                .status("PENDING")
                .paymentMethod("TELEBIRR")
                .month(10)
                .year(2026)
                .txRef("TX-" + UUID.randomUUID())
                .build());

        // In order to save a 2nd payment while first is pending, simulate 2nd arriving after 1st moves to confirmation,
        // or update first payment status to PENDING_CONFIRMATION / test concurrency on applyPayment directly:
        Payment payment2 = paymentRepository.save(Payment.builder()
                .school(charge.getSchool())
                .student(charge.getStudent())
                .feeType(charge.getFeeType())
                .charge(charge)
                .amount(paymentAmount)
                .status("SUCCESS")
                .paymentMethod("TELEBIRR")
                .month(10)
                .year(2026)
                .txRef("TX-" + UUID.randomUUID())
                .build());

        payment1.setStatus("SUCCESS");
        paymentRepository.save(payment1);

        int threads = 2;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threads);

        AtomicInteger appliedCount = new AtomicInteger(0);
        AtomicInteger rejectedCount = new AtomicInteger(0);

        TransactionTemplate txTemplate = new TransactionTemplate(transactionManager);

        executor.submit(() -> {
            try {
                startLatch.await();
                boolean applied = txTemplate.execute(status ->
                        chargeService.applyPayment(charge.getId(), payment1.getId()));
                if (Boolean.TRUE.equals(applied)) {
                    appliedCount.incrementAndGet();
                } else {
                    rejectedCount.incrementAndGet();
                }
            } catch (Exception e) {
                rejectedCount.incrementAndGet();
            } finally {
                doneLatch.countDown();
            }
        });

        executor.submit(() -> {
            try {
                startLatch.await();
                boolean applied = txTemplate.execute(status ->
                        chargeService.applyPayment(charge.getId(), payment2.getId()));
                if (Boolean.TRUE.equals(applied)) {
                    appliedCount.incrementAndGet();
                } else {
                    rejectedCount.incrementAndGet();
                }
            } catch (Exception e) {
                rejectedCount.incrementAndGet();
            } finally {
                doneLatch.countDown();
            }
        });

        startLatch.countDown();
        assertTrue(doneLatch.await(10, TimeUnit.SECONDS));
        executor.shutdown();

        // Exactly one should succeed, one routed to review queue
        assertEquals(1, appliedCount.get(), "Exactly one 60% payment must be applied");
        assertEquals(1, rejectedCount.get(), "The second 60% payment must be rejected/routed to review queue");

        StudentCharge updatedCharge = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertEquals(new BigDecimal("600.00"), updatedCharge.getAmountPaid());
        assertEquals(ChargeStatus.PARTIAL, updatedCharge.getStatus());
        assertTrue(updatedCharge.getAmountPaid().compareTo(updatedCharge.getAmountDue()) <= 0);

        List<PaymentReviewQueue> reviews = paymentReviewQueueRepository.findAll();
        assertEquals(1, reviews.size());
        assertEquals("AMOUNT_MISMATCH", reviews.get(0).getReason());
        assertTrue(reviews.get(0).getDetails().contains("exceeds outstanding"));
    }

    @Test
    @DisplayName("Webhook replay idempotency: re-applying already applied payment returns true and does not double-charge")
    void testWebhookReplay_idempotent() {
        Payment payment = paymentRepository.save(Payment.builder()
                .school(charge.getSchool())
                .student(charge.getStudent())
                .feeType(charge.getFeeType())
                .charge(charge)
                .amount(new BigDecimal("400.00"))
                .status("SUCCESS")
                .paymentMethod("TELEBIRR")
                .month(10)
                .year(2026)
                .txRef("TX-REPLAY-1")
                .build());

        boolean firstApply = chargeService.applyPayment(charge.getId(), payment.getId());
        assertTrue(firstApply);

        StudentCharge chargeAfterFirst = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertEquals(new BigDecimal("400.00"), chargeAfterFirst.getAmountPaid());
        assertEquals(ChargeStatus.PARTIAL, chargeAfterFirst.getStatus());

        // Replay same webhook
        boolean secondApply = chargeService.applyPayment(charge.getId(), payment.getId());
        assertTrue(secondApply);

        StudentCharge chargeAfterSecond = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertEquals(new BigDecimal("400.00"), chargeAfterSecond.getAmountPaid(), "Amount paid must not double charge on webhook replay");
    }

    @Test
    @DisplayName("Unique pending index: cannot have two PENDING payments for the same charge")
    void testUniquePendingPaymentIndex() {
        Payment pending1 = Payment.builder()
                .school(charge.getSchool())
                .student(charge.getStudent())
                .feeType(charge.getFeeType())
                .charge(charge)
                .amount(new BigDecimal("500.00"))
                .status("PENDING")
                .paymentMethod("TELEBIRR")
                .month(10)
                .year(2026)
                .txRef("TX-PENDING-1")
                .build();
        paymentRepository.saveAndFlush(pending1);

        Payment pending2 = Payment.builder()
                .school(charge.getSchool())
                .student(charge.getStudent())
                .feeType(charge.getFeeType())
                .charge(charge)
                .amount(new BigDecimal("500.00"))
                .status("PENDING")
                .paymentMethod("CBE")
                .month(10)
                .year(2026)
                .txRef("TX-PENDING-2")
                .build();

        assertThrows(DataIntegrityViolationException.class, () -> {
            paymentRepository.saveAndFlush(pending2);
        }, "Unique partial index idx_payments_one_pending_per_charge must prevent second PENDING payment");
    }

    @Test
    @DisplayName("Expiry frees the pending payment slot")
    void testExpiryFreesPendingPaymentSlot() {
        Payment pending1 = Payment.builder()
                .school(charge.getSchool())
                .student(charge.getStudent())
                .feeType(charge.getFeeType())
                .charge(charge)
                .amount(new BigDecimal("500.00"))
                .status("PENDING")
                .paymentMethod("TELEBIRR")
                .month(10)
                .year(2026)
                .txRef("TX-PENDING-EXPIRY-1")
                .build();
        paymentRepository.saveAndFlush(pending1);

        // Expire the pending payment
        pending1.setStatus("EXPIRED");
        paymentRepository.saveAndFlush(pending1);

        // A new pending payment should now succeed
        Payment pending2 = Payment.builder()
                .school(charge.getSchool())
                .student(charge.getStudent())
                .feeType(charge.getFeeType())
                .charge(charge)
                .amount(new BigDecimal("500.00"))
                .status("PENDING")
                .paymentMethod("TELEBIRR")
                .month(10)
                .year(2026)
                .txRef("TX-PENDING-EXPIRY-2")
                .build();

        assertDoesNotThrow(() -> {
            paymentRepository.saveAndFlush(pending2);
        });
    }
}
