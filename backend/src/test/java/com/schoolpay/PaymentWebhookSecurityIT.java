package com.schoolpay;

import com.schoolpay.config.PaymentConfig;
import com.schoolpay.exception.UnauthorizedException;
import com.schoolpay.model.*;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.PaymentReviewQueueRepository;
import com.schoolpay.repository.PaymentStatusHistoryRepository;
import com.schoolpay.repository.WebhookEventRepository;
import com.schoolpay.service.PaymentProcessingService;
import com.schoolpay.service.PaymentReviewService;
import com.schoolpay.service.PaymentStateMachine;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;

@org.springframework.test.context.jdbc.Sql(statements = "TRUNCATE TABLE payment_journal")
public class PaymentWebhookSecurityIT extends AbstractPostgresIT {

    @Autowired
    private PaymentProcessingService paymentProcessingService;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private WebhookEventRepository webhookEventRepository;

    @Autowired
    private com.schoolpay.service.WebhookEventService webhookEventService;

    @Autowired
    private PaymentReviewQueueRepository reviewQueueRepository;

    @Autowired
    private PaymentStatusHistoryRepository historyRepository;

    @Autowired
    private com.schoolpay.repository.SchoolRepository schoolRepository;

    @Autowired
    private com.schoolpay.repository.StudentRepository studentRepository;

    @Autowired
    private com.schoolpay.repository.FeeTypeRepository feeTypeRepository;

    @Autowired
    private com.schoolpay.repository.PlatformFeeLedgerRepository platformFeeLedgerRepository;

    @Autowired
    private com.schoolpay.repository.ChargeAdjustmentRepository chargeAdjustmentRepository;

    @Autowired
    private com.schoolpay.repository.StudentChargeRepository studentChargeRepository;

    @Autowired
    private PaymentConfig paymentConfig;

    @Autowired
    private TestRestTemplate restTemplate;

    private Payment payment;
    private Student student;
    private School school;
    private FeeType feeType;

    @BeforeEach
    void setUp() {
        platformFeeLedgerRepository.deleteAll();
        chargeAdjustmentRepository.deleteAll();
        historyRepository.deleteAll();
        reviewQueueRepository.deleteAll();
        webhookEventRepository.deleteAll();
        paymentRepository.deleteAll();
        studentChargeRepository.deleteAll();
        feeTypeRepository.deleteAll();

        school = schoolRepository.save(School.builder()
                .name("Webhook Test School")
                .phone("0911003344")
                .subscriptionStatus("ACTIVE")
                .build());

        student = studentRepository.save(Student.builder()
                .fullName("Webhook Student")
                .grade("Grade 5")
                .parentName("Parent Webhook")
                .parentPhone("0911334455")
                .school(school)
                .isActive(true)
                .build());

        feeType = feeTypeRepository.save(FeeType.builder()
                .name("Monthly Tuition")
                .amount(new BigDecimal("2500.00"))
                .type("TUITION")
                .academicYear("2026/2027")
                .school(school)
                .isActive(true)
                .build());

        payment = Payment.builder()
                .student(student)
                .school(school)
                .feeType(feeType)
                .txRef("WEBHOOK-TEST-" + System.currentTimeMillis())
                .status("PENDING")
                .amount(new BigDecimal("2500.00"))
                .paymentMethod("TELEBIRR")
                .month(10)
                .year(2026)
                .build();
        payment = paymentRepository.save(payment);
    }

    @Test
    @DisplayName("Replay protection: Duplicate payload returns idempotent 200 without duplicate mutations")
    void testReplayProtection() {
        String payload = String.format("{\"txRef\":\"%s\",\"status\":\"SUCCESS\",\"amount\":2500.00}", payment.getTxRef());

        // First webhook call
        String outcome1 = paymentProcessingService.processWebhook("TELEBIRR", payload, Collections.emptyMap());
        assertEquals("success", outcome1);

        Payment p1 = paymentRepository.findById(payment.getId()).orElseThrow();
        assertEquals("PAID", p1.getStatus());

        List<PaymentStatusHistory> history1 = historyRepository.findByPaymentIdOrderByCreatedAtDesc(payment.getId());
        assertEquals(1, history1.size());

        // Replay of identical payload
        String outcome2 = paymentProcessingService.processWebhook("TELEBIRR", payload, Collections.emptyMap());
        assertEquals("duplicate_ignored", outcome2);

        // Verify no second history record was created
        List<PaymentStatusHistory> history2 = historyRepository.findByPaymentIdOrderByCreatedAtDesc(payment.getId());
        assertEquals(1, history2.size());
    }

    @Test
    @DisplayName("Bad / missing signature in prod mode throws UnauthorizedException (HTTP 401)")
    void testBadSignatureRejected() {
        // Temporarily disable sandbox mode
        boolean originalSandbox = paymentConfig.isSandboxMode();
        paymentConfig.setSandboxMode(false);

        try {
            String payload = String.format("{\"txRef\":\"%s\",\"status\":\"SUCCESS\",\"amount\":2500.00}", payment.getTxRef());

            // No X-Telebirr-Signature header in prod
            assertThrows(UnauthorizedException.class, () ->
                    paymentProcessingService.processWebhook("TELEBIRR", payload, Collections.emptyMap()));

            // Invalid signature header
            assertThrows(UnauthorizedException.class, () ->
                    paymentProcessingService.processWebhook("TELEBIRR", payload, Map.of("X-Telebirr-Signature", "")));

            // Ensure payment remains PENDING
            Payment unchanged = paymentRepository.findById(payment.getId()).orElseThrow();
            assertEquals("PENDING", unchanged.getStatus());

        } finally {
            paymentConfig.setSandboxMode(originalSandbox);
        }
    }

    @Test
    @DisplayName("Amount mismatch on PAID webhook is queued for manual review, not marked PAID")
    void testAmountMismatchQueuedForReview() {
        // Payment expected amount is 2500.00, gateway reports 1500.00
        String payload = String.format("{\"txRef\":\"%s\",\"status\":\"SUCCESS\",\"amount\":1500.00}", payment.getTxRef());

        String outcome = paymentProcessingService.processWebhook("TELEBIRR", payload, Collections.emptyMap());
        assertEquals("amount_mismatch_queued", outcome);

        Payment current = paymentRepository.findById(payment.getId()).orElseThrow();
        assertEquals("PENDING", current.getStatus(), "Payment must remain PENDING on amount mismatch");

        List<PaymentReviewQueue> queue = reviewQueueRepository.findAll();
        assertEquals(1, queue.size());
        assertEquals("AMOUNT_MISMATCH", queue.get(0).getReason());
        assertTrue(queue.get(0).getDetails().contains("Expected ETB 2500.00 but gateway reported ETB 1500.00"));
    }

    @Autowired
    private PaymentReviewService paymentReviewService;

    @Autowired
    private PaymentStateMachine paymentStateMachine;

    @Test
    @DisplayName("Late payment: PAID webhook for EXPIRED payment is queued for manual review, and admin resolution produces status history")
    void testLatePaymentQueuedForReviewAndResolvedByAdmin() {
        // Expire the payment via state machine
        paymentStateMachine.transition(payment, com.schoolpay.model.PaymentStatus.EXPIRED,
                com.schoolpay.model.PaymentTransitionSource.SCHEDULER, "Payment expired after 30 minutes");

        String payload = String.format("{\"txRef\":\"%s\",\"status\":\"SUCCESS\",\"amount\":2500.00}", payment.getTxRef());

        String outcome = paymentProcessingService.processWebhook("TELEBIRR", payload, Collections.emptyMap());
        assertEquals("late_payment_queued", outcome);

        Payment current = paymentRepository.findById(payment.getId()).orElseThrow();
        assertEquals("EXPIRED", current.getStatus(), "Payment status must not silently flip to PAID");

        List<PaymentReviewQueue> queue = reviewQueueRepository.findAll();
        assertEquals(1, queue.size());
        PaymentReviewQueue reviewItem = queue.get(0);
        assertEquals("LATE_PAYMENT", reviewItem.getReason());

        // Now admin resolves the review item
        com.schoolpay.dto.ResolvePaymentReviewRequest resolveRequest = new com.schoolpay.dto.ResolvePaymentReviewRequest();
        resolveRequest.setAction("ACCEPT_PAYMENT");
        resolveRequest.setResolutionNote("Bank confirmation receipt verified manually");

        paymentReviewService.resolveReview(reviewItem.getId(), resolveRequest, null);

        // Verify payment is now PAID
        Payment resolvedPayment = paymentRepository.findById(payment.getId()).orElseThrow();
        assertEquals("PAID", resolvedPayment.getStatus());

        // Verify status history row
        List<PaymentStatusHistory> history = historyRepository.findByPaymentIdOrderByCreatedAtDesc(payment.getId());
        // History should contain: EXPIRED -> PAID (source ADMIN_REVIEW), and PENDING -> EXPIRED (source SCHEDULER)
        assertTrue(history.size() >= 2);
        PaymentStatusHistory latestTransition = history.get(0);
        assertEquals("EXPIRED", latestTransition.getFromStatus());
        assertEquals("PAID", latestTransition.getToStatus());
        assertEquals("ADMIN_REVIEW", latestTransition.getSource());
        assertTrue(latestTransition.getReason().contains("Bank confirmation receipt verified manually"));
    }

    @Test
    @DisplayName("Unknown txRef webhook is queued for manual review")
    void testUnknownTxRefQueued() {
        String payload = "{\"txRef\":\"NON-EXISTENT-TX\",\"status\":\"SUCCESS\",\"amount\":1000.00}";

        String outcome = paymentProcessingService.processWebhook("TELEBIRR", payload, Collections.emptyMap());
        assertEquals("unknown_txref_queued", outcome);

        List<PaymentReviewQueue> queue = reviewQueueRepository.findAll();
        assertEquals(1, queue.size());
        assertEquals("UNKNOWN_TXREF", queue.get(0).getReason());
    }

    @Test
    @DisplayName("Concurrency: Two simultaneous identical PAID webhooks produce exactly one PAID transition")
    void testConcurrentWebhooksProduceSinglePaidTransition() throws Exception {
        String payload = String.format("{\"txRef\":\"%s\",\"status\":\"SUCCESS\",\"amount\":2500.00}", payment.getTxRef());

        ExecutorService executor = Executors.newFixedThreadPool(2);
        CountDownLatch startLatch = new CountDownLatch(1);

        Callable<String> task = () -> {
            startLatch.await();
            return paymentProcessingService.processWebhook("TELEBIRR", payload, Collections.emptyMap());
        };

        Future<String> f1 = executor.submit(task);
        Future<String> f2 = executor.submit(task);

        // Fire both threads at once
        startLatch.countDown();

        String res1 = f1.get(5, TimeUnit.SECONDS);
        String res2 = f2.get(5, TimeUnit.SECONDS);
        executor.shutdown();

        // One must succeed, the other must be recognized as duplicate or idempotent
        assertTrue("success".equals(res1) || "duplicate_ignored".equals(res1) || "already_paid".equals(res1));
        assertTrue("success".equals(res2) || "duplicate_ignored".equals(res2) || "already_paid".equals(res2));

        Payment finalPayment = paymentRepository.findById(payment.getId()).orElseThrow();
        assertEquals("PAID", finalPayment.getStatus());

        List<PaymentStatusHistory> history = historyRepository.findByPaymentIdOrderByCreatedAtDesc(payment.getId());
        assertEquals(1, history.size(), "Only one history record should be written despite concurrent webhooks");
    }

    @Test
    @DisplayName("Sandbox confirm endpoint returns 404 NOT_FOUND when sandbox is disabled")
    void testSandboxConfirmReturns404WhenDisabled() {
        boolean original = paymentConfig.isSandboxMode();
        paymentConfig.setSandboxMode(false);

        try {
            ResponseEntity<String> response = restTemplate.postForEntity(
                    "/api/payments/sandbox/confirm/" + payment.getTxRef(),
                    null,
                    String.class
            );
            assertEquals(HttpStatus.NOT_FOUND, response.getStatusCode());
        } finally {
            paymentConfig.setSandboxMode(original);
        }
    }

    @Test
    @DisplayName("Crash Reprocessing: Uncompleted webhook with outcome=PROCESSING and processed_at=null is reprocessed successfully")
    void testCrashMidFlightWebhookReprocessesSuccessfully() {
        String payload = String.format("{\"txRef\":\"%s\",\"status\":\"SUCCESS\",\"amount\":2500.00}", payment.getTxRef());
        String payloadHash = paymentProcessingService.computeSha256(payload);

        // Simulate crash mid-flight: record event with PROCESSING and NULL processed_at older than 5-minute lease
        webhookEventRepository.save(WebhookEvent.builder()
                .gateway("TELEBIRR")
                .eventId("CRASH-EVT-001")
                .payloadHash(payloadHash)
                .outcome("PROCESSING")
                .receivedAt(java.time.LocalDateTime.now().minusMinutes(10))
                .build());

        WebhookEvent seeded = webhookEventRepository.findByGatewayAndPayloadHash("TELEBIRR", payloadHash).orElseThrow();
        assertEquals("PROCESSING", seeded.getOutcome());
        assertNull(seeded.getProcessedAt(), "Mid-flight crash leaves processed_at as NULL");

        // Webhook arrives again (gateway retry after lease expiry)
        String outcome = paymentProcessingService.processWebhook("TELEBIRR", payload, Collections.emptyMap());
        assertEquals("success", outcome);

        // Assert payment transitioned to PAID
        Payment reloaded = paymentRepository.findById(payment.getId()).orElseThrow();
        assertEquals("PAID", reloaded.getStatus());

        // Assert webhook event is now updated with PROCESSED_PAID and non-null processed_at
        WebhookEvent updated = webhookEventRepository.findByGatewayAndPayloadHash("TELEBIRR", payloadHash).orElseThrow();
        assertEquals("PROCESSED_PAID", updated.getOutcome());
        assertNotNull(updated.getProcessedAt());

        // A third call now returns duplicate_ignored
        String outcomeReplay = paymentProcessingService.processWebhook("TELEBIRR", payload, Collections.emptyMap());
        assertEquals("duplicate_ignored", outcomeReplay);
    }

    @Test
    @DisplayName("Slow attempt and retry cannot both apply: second attempt re-reads under row lock and rejects second PAID transition")
    void testSlowAttemptAndRetryCannotBothApply() {
        String payload = String.format("{\"txRef\":\"%s\",\"status\":\"SUCCESS\",\"amount\":2500.00}", payment.getTxRef());
        String payloadHash = paymentProcessingService.computeSha256(payload);

        // Attempt 1 completes successfully and transitions payment to PAID
        String outcome1 = paymentProcessingService.processWebhook("TELEBIRR", payload, Collections.emptyMap());
        assertEquals("success", outcome1);

        Payment p1 = paymentRepository.findById(payment.getId()).orElseThrow();
        assertEquals("PAID", p1.getStatus());

        List<PaymentStatusHistory> histories = historyRepository.findByPaymentIdOrderByCreatedAtDesc(payment.getId());
        assertEquals(1, histories.size());
        assertEquals("PAID", histories.get(0).getToStatus());

        // Now simulate a retry where lease was assumed expired:
        // Even if webhook event record had PROCESSING and null processed_at:
        WebhookEvent event = webhookEventRepository.findByGatewayAndPayloadHash("TELEBIRR", payloadHash).orElseThrow();
        event.setOutcome("PROCESSING");
        event.setProcessedAt(null);
        event.setReceivedAt(java.time.LocalDateTime.now().minusMinutes(10));
        webhookEventRepository.save(event);

        // Attempt 2 runs: it re-reads payment under pessimistic row lock and discovers it is already PAID
        String outcome2 = paymentProcessingService.processWebhook("TELEBIRR", payload, Collections.emptyMap());
        assertEquals("already_paid", outcome2);

        // Assert state machine did NOT create a second status history
        List<PaymentStatusHistory> historiesAfter = historyRepository.findByPaymentIdOrderByCreatedAtDesc(payment.getId());
        assertEquals(1, historiesAfter.size(), "State machine must reject a second PAID transition; status history remains exactly 1");
    }
}
