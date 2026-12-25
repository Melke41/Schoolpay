package com.schoolpay;

import com.schoolpay.exception.IllegalPaymentStateException;
import com.schoolpay.model.*;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.PaymentStatusHistoryRepository;
import com.schoolpay.service.PaymentStateMachine;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@org.springframework.test.context.jdbc.Sql(statements = "TRUNCATE TABLE payment_journal")
public class PaymentStateMachineTest extends AbstractPostgresIT {

    @Autowired
    private PaymentStateMachine stateMachine;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private PaymentStatusHistoryRepository historyRepository;

    @Autowired
    private com.schoolpay.repository.SchoolRepository schoolRepository;

    @Autowired
    private com.schoolpay.repository.StudentRepository studentRepository;

    @Autowired
    private com.schoolpay.repository.FeeTypeRepository feeTypeRepository;

    private Payment payment;
    private Student student;
    private FeeType feeType;

    @BeforeEach
    void setUp() {
        historyRepository.deleteAll();
        paymentRepository.deleteAll();

        School school = schoolRepository.save(School.builder()
                .name("State Machine Test School")
                .phone("0911001122")
                .subscriptionStatus("ACTIVE")
                .build());

        student = studentRepository.save(Student.builder()
                .fullName("Test Student")
                .grade("Grade 1")
                .parentName("Parent Name")
                .parentPhone("0911223344")
                .school(school)
                .isActive(true)
                .build());

        feeType = feeTypeRepository.save(FeeType.builder()
                .name("Tuition Fee")
                .amount(new BigDecimal("1500.00"))
                .type("TUITION")
                .academicYear("2026/2027")
                .school(school)
                .isActive(true)
                .build());

        payment = Payment.builder()
                .student(student)
                .school(school)
                .feeType(feeType)
                .txRef("TEST-TX-" + System.currentTimeMillis())
                .status("PENDING")
                .amount(new BigDecimal("1500.00"))
                .paymentMethod("TELEBIRR")
                .month(10)
                .year(2026)
                .build();
        payment = paymentRepository.save(payment);
    }

    @Test
    @DisplayName("Allowed transition: PENDING -> PAID")
    void testPendingToPaid() {
        stateMachine.transition(payment, PaymentStatus.PAID, PaymentTransitionSource.WEBHOOK, "Webhook confirmed");

        Payment updated = paymentRepository.findById(payment.getId()).orElseThrow();
        assertEquals("PAID", updated.getStatus());
        assertNotNull(updated.getPaidAt());

        List<PaymentStatusHistory> history = historyRepository.findByPaymentIdOrderByCreatedAtDesc(payment.getId());
        assertEquals(1, history.size());
        assertEquals("PENDING", history.get(0).getFromStatus());
        assertEquals("PAID", history.get(0).getToStatus());
        assertEquals(PaymentTransitionSource.WEBHOOK.name(), history.get(0).getSource());
        assertEquals("Webhook confirmed", history.get(0).getReason());
    }

    @Test
    @DisplayName("Allowed transition: PENDING -> FAILED")
    void testPendingToFailed() {
        stateMachine.transition(payment, PaymentStatus.FAILED, PaymentTransitionSource.WEBHOOK, "Payment failed");

        Payment updated = paymentRepository.findById(payment.getId()).orElseThrow();
        assertEquals("FAILED", updated.getStatus());

        List<PaymentStatusHistory> history = historyRepository.findByPaymentIdOrderByCreatedAtDesc(payment.getId());
        assertEquals(1, history.size());
        assertEquals("FAILED", history.get(0).getToStatus());
    }

    @Test
    @DisplayName("Allowed transition: PENDING -> EXPIRED")
    void testPendingToExpired() {
        stateMachine.transition(payment, PaymentStatus.EXPIRED, PaymentTransitionSource.SCHEDULER, "Expired after 30m");

        Payment updated = paymentRepository.findById(payment.getId()).orElseThrow();
        assertEquals("EXPIRED", updated.getStatus());

        List<PaymentStatusHistory> history = historyRepository.findByPaymentIdOrderByCreatedAtDesc(payment.getId());
        assertEquals(1, history.size());
        assertEquals("EXPIRED", history.get(0).getToStatus());
        assertEquals(PaymentTransitionSource.SCHEDULER.name(), history.get(0).getSource());
    }

    @Test
    @DisplayName("Allowed transition: PENDING -> CANCELLED")
    void testPendingToCancelled() {
        stateMachine.transition(payment, PaymentStatus.CANCELLED, PaymentTransitionSource.ADMIN, "Cancelled by admin");

        Payment updated = paymentRepository.findById(payment.getId()).orElseThrow();
        assertEquals("CANCELLED", updated.getStatus());
    }

    @Test
    @DisplayName("Allowed transition: PAID -> REFUNDED")
    void testPaidToRefunded() {
        stateMachine.transition(payment, PaymentStatus.PAID, PaymentTransitionSource.WEBHOOK, "Paid");
        stateMachine.transition(payment, PaymentStatus.REFUNDED, PaymentTransitionSource.ADMIN, "Refunded via admin");

        Payment updated = paymentRepository.findById(payment.getId()).orElseThrow();
        assertEquals("REFUNDED", updated.getStatus());

        List<PaymentStatusHistory> history = historyRepository.findByPaymentIdOrderByCreatedAtDesc(payment.getId());
        assertEquals(2, history.size());
    }

    @Test
    @DisplayName("Terminal state: FAILED -> PAID is illegal (throws 409 IllegalPaymentStateException)")
    void testFailedToPaidIsIllegal() {
        stateMachine.transition(payment, PaymentStatus.FAILED, PaymentTransitionSource.WEBHOOK, "Failed");

        IllegalPaymentStateException ex = assertThrows(IllegalPaymentStateException.class, () ->
                stateMachine.transition(payment, PaymentStatus.PAID, PaymentTransitionSource.WEBHOOK, "Late pay"));

        assertTrue(ex.getMessage().contains("Illegal payment status transition"));
    }

    @Test
    @DisplayName("Terminal state: EXPIRED -> PAID is illegal for every non-review source")
    void testExpiredToPaidIsIllegalForNonReviewSources() {
        stateMachine.transition(payment, PaymentStatus.EXPIRED, PaymentTransitionSource.SCHEDULER, "Expired");

        for (PaymentTransitionSource nonReviewSource : List.of(
                PaymentTransitionSource.WEBHOOK,
                PaymentTransitionSource.SCHEDULER,
                PaymentTransitionSource.RECONCILIATION,
                PaymentTransitionSource.SYSTEM,
                PaymentTransitionSource.ADMIN)) {
            assertThrows(IllegalPaymentStateException.class, () ->
                    stateMachine.transition(payment, PaymentStatus.PAID, nonReviewSource, "Late pay attempt"),
                    "Transition EXPIRED -> PAID should be illegal for source " + nonReviewSource);
        }
    }

    @Test
    @DisplayName("Terminal state: EXPIRED -> PAID is legal for review source (ADMIN_REVIEW) with a non-blank reason")
    void testExpiredToPaidIsLegalForReviewSourceWithReason() {
        stateMachine.transition(payment, PaymentStatus.EXPIRED, PaymentTransitionSource.SCHEDULER, "Expired");

        Payment updated = stateMachine.transition(payment, PaymentStatus.PAID, PaymentTransitionSource.ADMIN_REVIEW, "Late payment verified manually via bank statement");

        assertEquals("PAID", updated.getStatus());
        assertNotNull(updated.getPaidAt());

        List<PaymentStatusHistory> history = historyRepository.findByPaymentIdOrderByCreatedAtDesc(payment.getId());
        assertEquals(2, history.size());
        assertEquals("EXPIRED", history.get(0).getFromStatus());
        assertEquals("PAID", history.get(0).getToStatus());
        assertEquals(PaymentTransitionSource.ADMIN_REVIEW.name(), history.get(0).getSource());
        assertEquals("Late payment verified manually via bank statement", history.get(0).getReason());
    }

    @Test
    @DisplayName("Terminal state: EXPIRED -> PAID is illegal for review source (ADMIN_REVIEW) without a reason")
    void testExpiredToPaidIsIllegalForReviewSourceWithoutReason() {
        stateMachine.transition(payment, PaymentStatus.EXPIRED, PaymentTransitionSource.SCHEDULER, "Expired");

        // null reason
        assertThrows(IllegalPaymentStateException.class, () ->
                stateMachine.transition(payment, PaymentStatus.PAID, PaymentTransitionSource.ADMIN_REVIEW, null));

        // blank reason
        assertThrows(IllegalPaymentStateException.class, () ->
                stateMachine.transition(payment, PaymentStatus.PAID, PaymentTransitionSource.ADMIN_REVIEW, "   "));
    }

    @Test
    @DisplayName("Terminal state: CANCELLED -> PAID is illegal")
    void testCancelledToPaidIsIllegal() {
        stateMachine.transition(payment, PaymentStatus.CANCELLED, PaymentTransitionSource.ADMIN, "Cancelled");

        assertThrows(IllegalPaymentStateException.class, () ->
                stateMachine.transition(payment, PaymentStatus.PAID, PaymentTransitionSource.WEBHOOK, "Pay"));
    }

    @Test
    @DisplayName("Terminal state: REFUNDED -> PAID is illegal")
    void testRefundedToPaidIsIllegal() {
        stateMachine.transition(payment, PaymentStatus.PAID, PaymentTransitionSource.WEBHOOK, "Paid");
        stateMachine.transition(payment, PaymentStatus.REFUNDED, PaymentTransitionSource.ADMIN, "Refunded");

        assertThrows(IllegalPaymentStateException.class, () ->
                stateMachine.transition(payment, PaymentStatus.PAID, PaymentTransitionSource.WEBHOOK, "Pay"));
    }

    @Test
    @DisplayName("Illegal transition: PAID -> FAILED")
    void testPaidToFailedIsIllegal() {
        stateMachine.transition(payment, PaymentStatus.PAID, PaymentTransitionSource.WEBHOOK, "Paid");

        assertThrows(IllegalPaymentStateException.class, () ->
                stateMachine.transition(payment, PaymentStatus.FAILED, PaymentTransitionSource.WEBHOOK, "Failed"));
    }

    @Test
    @DisplayName("Idempotency: PENDING -> PENDING or PAID -> PAID is a no-op")
    void testIdempotentTransitions() {
        stateMachine.transition(payment, PaymentStatus.PENDING, PaymentTransitionSource.SYSTEM, "No-op");
        assertEquals(0, historyRepository.findByPaymentIdOrderByCreatedAtDesc(payment.getId()).size());

        stateMachine.transition(payment, PaymentStatus.PAID, PaymentTransitionSource.WEBHOOK, "First Paid");
        assertEquals(1, historyRepository.findByPaymentIdOrderByCreatedAtDesc(payment.getId()).size());

        // Repeated PAID transition
        stateMachine.transition(payment, PaymentStatus.PAID, PaymentTransitionSource.WEBHOOK, "Second Paid");
        assertEquals(1, historyRepository.findByPaymentIdOrderByCreatedAtDesc(payment.getId()).size());
    }
}
