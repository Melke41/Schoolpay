package com.schoolpay.service;

import com.schoolpay.config.PaymentConfig;
import com.schoolpay.exception.UnauthorizedException;
import com.schoolpay.gateway.GatewayRegistry;
import com.schoolpay.gateway.GatewayStatusResult;
import com.schoolpay.gateway.GatewayWebhookResult;
import com.schoolpay.gateway.PaymentGatewayAdapter;
import com.schoolpay.model.*;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.PaymentReviewQueueRepository;
import com.schoolpay.repository.WebhookEventRepository;
import com.schoolpay.util.EthiopianCalendarUtil;
import com.schoolpay.util.LogMasker;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.time.Month;
import java.time.format.TextStyle;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.math.BigDecimal;

import com.schoolpay.annotation.CrossTenantAccess;

@Service
@RequiredArgsConstructor
@Slf4j
@CrossTenantAccess(reason = "Gateway webhook resolution across tenants by transaction reference")
public class PaymentProcessingService {

    private final GatewayRegistry gatewayRegistry;
    private final PaymentRepository paymentRepository;
    private final PaymentStateMachine paymentStateMachine;
    private final WebhookEventRepository webhookEventRepository;
    private final WebhookEventService webhookEventService;
    private final PaymentReviewQueueRepository paymentReviewQueueRepository;
    private final NotificationService notificationService;
    private final NotificationCenterService notificationCenterService;
    private final LogMasker logMasker;

    @Autowired(required = false)
    private AuditLogService auditLogService;

    @Autowired(required = false)
    private com.schoolpay.monitoring.SchoolPayMetrics schoolPayMetrics;

    @Autowired(required = false)
    private DashboardService dashboardService;

    @Autowired(required = false)
    private PaymentConfig paymentConfig;

    public static final long WEBHOOK_LEASE_MINUTES = 5L;

    @com.schoolpay.annotation.CrossTenantAccess(reason = "Processes gateway webhooks by txRef without JWT")
    public String processWebhook(String gatewayName, String rawPayload, Map<String, String> headers) {
        PaymentGatewayAdapter adapter = gatewayRegistry.getAdapterByGatewayName(gatewayName);
        String payloadHash = computeSha256(rawPayload);

        // 1. Webhook Signature Verification BEFORE any DB mutation
        boolean signatureValid = adapter.verifyWebhookSignature(rawPayload, headers);
        if (!signatureValid) {
            log.warn("Webhook signature rejected for gateway {}. Payload descriptor: {}",
                    gatewayName, logMasker.maskPayload(rawPayload));
            if (auditLogService != null) {
                auditLogService.logPayment(
                        "GATEWAY",
                        "SYSTEM",
                        null,
                        null,
                        null,
                        "WEBHOOK_REJECTED: Invalid signature from gateway " + gatewayName,
                        "system"
                );
            }
            throw new UnauthorizedException("Invalid webhook signature for gateway " + gatewayName);
        }

        // 2. Parse Webhook Payload (in-memory parse before DB transaction)
        GatewayWebhookResult result = adapter.parseWebhook(rawPayload, headers);

        // 3. Replay Protection: Check if already successfully processed
        Optional<WebhookEvent> existingEventOpt = webhookEventRepository.findByGatewayAndPayloadHash(adapter.getGatewayName(), payloadHash);
        if (existingEventOpt.isPresent()) {
            WebhookEvent existing = existingEventOpt.get();
            if (existing.getProcessedAt() != null) {
                log.info("Duplicate completed webhook event detected for gateway {} and hash {}. Idempotent 200 OK.",
                        adapter.getGatewayName(), payloadHash);
                return "duplicate_ignored";
            }
            if ("PROCESSING".equalsIgnoreCase(existing.getOutcome())
                    && existing.getReceivedAt() != null
                    && existing.getReceivedAt().isAfter(LocalDateTime.now().minusMinutes(WEBHOOK_LEASE_MINUTES))) {
                log.info("Concurrent in-flight webhook execution detected for gateway {} and hash {}. Idempotent duplicate ignored.",
                        adapter.getGatewayName(), payloadHash);
                return "duplicate_ignored";
            }
            log.info("Webhook event previously recorded but uncompleted/crashed (outcome={}). Reprocessing lease expired...", existing.getOutcome());
        } else {
            // Reserve webhook event record
            boolean inserted = webhookEventService.recordEvent(
                    adapter.getGatewayName(),
                    result.getEventId(),
                    payloadHash,
                    "PROCESSING"
            );
            if (!inserted) {
                log.info("Concurrent webhook reservation race detected for gateway {} and hash {}. Idempotent duplicate ignored.",
                        adapter.getGatewayName(), payloadHash);
                return "duplicate_ignored";
            }
        }

        if (result.getTxRef() == null || result.getTxRef().isBlank()) {
            webhookEventService.updateOutcome(adapter.getGatewayName(), payloadHash, "MISSING_TXREF");
            log.warn("Webhook payload received from {} missing txRef", gatewayName);
            return "missing_txref";
        }

        // 4. Look up payment
        Optional<Payment> paymentOpt = paymentRepository.findByTxRefWithDetails(result.getTxRef());
        if (paymentOpt.isEmpty()) {
            log.warn("Payment not found for webhook txRef: {}. Adding to review queue.", result.getTxRef());
            paymentReviewQueueRepository.save(PaymentReviewQueue.builder()
                    .txRef(result.getTxRef())
                    .reason("UNKNOWN_TXREF")
                    .details("Webhook received for unknown transaction reference: " + result.getTxRef())
                    .status("OPEN")
                    .build());
            webhookEventService.updateOutcome(adapter.getGatewayName(), payloadHash, "UNKNOWN_TXREF_QUEUED");
            return "unknown_txref_queued";
        }

        Payment payment = paymentOpt.get();
        Long schoolId = payment.getSchool() != null ? payment.getSchool().getId() : null;

        try {
            if (schoolId != null) {
                com.schoolpay.util.TenantContext.setCurrentSchoolId(schoolId);
            }

            // 5. Server-side verify for live Chapa webhooks before trusting webhook status/amount
            BigDecimal effectiveReportedAmount = result.getAmount();
            String effectiveStatus = result.getStatus();

            if ("CHAPA".equalsIgnoreCase(adapter.getGatewayName())
                    && paymentConfig != null && !paymentConfig.isChapaSandboxMode()) {
                GatewayStatusResult verified = adapter.queryStatus(payment.getTxRef());
                if (verified == null || !verified.isReachable()) {
                    log.warn("Chapa verify unreachable during webhook for txRef={}; leaving PENDING for reconciliation.",
                            payment.getTxRef());
                    webhookEventService.updateOutcome(adapter.getGatewayName(), payloadHash, "VERIFY_UNREACHABLE");
                    return "verify_unreachable";
                }
                if (verified.getTxRef() != null && !verified.getTxRef().equalsIgnoreCase(payment.getTxRef())) {
                    log.warn("Chapa verify tx_ref mismatch: expected {} but got {}", payment.getTxRef(), verified.getTxRef());
                    paymentReviewQueueRepository.save(PaymentReviewQueue.builder()
                            .payment(payment)
                            .txRef(payment.getTxRef())
                            .reason("STATUS_CONFLICT")
                            .details("Chapa verify returned mismatched tx_ref: " + verified.getTxRef())
                            .status("OPEN")
                            .build());
                    webhookEventService.updateOutcome(adapter.getGatewayName(), payloadHash, "TXREF_MISMATCH_QUEUED");
                    return "txref_mismatch_queued";
                }
                String expectedCurrency = payment.getCurrency() != null ? payment.getCurrency() : "ETB";
                if (verified.getCurrency() != null && !expectedCurrency.equalsIgnoreCase(verified.getCurrency())) {
                    log.warn("Chapa verify currency mismatch for {}: expected {} but got {}",
                            payment.getTxRef(), expectedCurrency, verified.getCurrency());
                    paymentReviewQueueRepository.save(PaymentReviewQueue.builder()
                            .payment(payment)
                            .txRef(payment.getTxRef())
                            .reason("STATUS_CONFLICT")
                            .details(String.format("Currency mismatch: expected %s but Chapa reported %s",
                                    expectedCurrency, verified.getCurrency()))
                            .status("OPEN")
                            .build());
                    webhookEventService.updateOutcome(adapter.getGatewayName(), payloadHash, "CURRENCY_MISMATCH_QUEUED");
                    return "currency_mismatch_queued";
                }
                if ("PAID".equalsIgnoreCase(verified.getStatus())) {
                    effectiveStatus = "SUCCESS";
                    if (verified.getAmount() != null) {
                        effectiveReportedAmount = verified.getAmount();
                    }
                    if (verified.getGatewayFee() != null) {
                        payment.setGatewayFeeAmount(verified.getGatewayFee());
                    }
                    if (verified.getGatewayReference() != null) {
                        payment.setGatewayReference(verified.getGatewayReference());
                    }
                    paymentRepository.save(payment);
                } else if ("FAILED".equalsIgnoreCase(verified.getStatus())) {
                    effectiveStatus = "FAILED";
                } else {
                    log.info("Chapa verify returned non-terminal status {} for txRef={}; ignoring webhook success claim.",
                            verified.getStatus(), payment.getTxRef());
                    webhookEventService.updateOutcome(adapter.getGatewayName(), payloadHash, "VERIFY_NOT_PAID");
                    return "verify_not_paid";
                }
            }

            // 6. Handle Status Transitions and Validations
            if ("SUCCESS".equalsIgnoreCase(effectiveStatus)) {
            // Amount Verification (Gateway amount must equal gross_amount)
            BigDecimal expectedGross = payment.getGrossAmount() != null ? payment.getGrossAmount() : payment.getAmount();
            if (effectiveReportedAmount != null && expectedGross != null
                    && expectedGross.compareTo(effectiveReportedAmount) != 0) {
                log.warn("Amount mismatch on payment {}: expected gross {} but received {}",
                        payment.getTxRef(), expectedGross, effectiveReportedAmount);
                paymentReviewQueueRepository.save(PaymentReviewQueue.builder()
                        .payment(payment)
                        .txRef(payment.getTxRef())
                        .reason("AMOUNT_MISMATCH")
                        .details(String.format(Locale.US, "Expected ETB %.2f but gateway reported ETB %.2f",
                                expectedGross, effectiveReportedAmount))
                        .status("OPEN")
                        .build());

                if (notificationCenterService != null && payment.getSchool() != null) {
                    notificationCenterService.createNotification(
                            payment.getSchool().getId(),
                            "PAYMENT_REVIEW",
                            "Payment Amount Mismatch",
                            String.format("Payment %s amount mismatch: expected ETB %s, reported ETB %s",
                                    payment.getTxRef(), expectedGross, effectiveReportedAmount),
                            payment.getId(),
                            "PAYMENT"
                    );
                }
                webhookEventService.updateOutcome(adapter.getGatewayName(), payloadHash, "AMOUNT_MISMATCH_QUEUED");
                return "amount_mismatch_queued";
            }

            // Status check
            Payment latestPayment = paymentRepository.findById(payment.getId()).orElse(payment);
            PaymentStatus currentStatus = paymentStateMachine.parseStatus(latestPayment.getStatus());
            if (currentStatus == PaymentStatus.PAID) {
                log.info("Payment {} is already PAID. Duplicate notification ignored.", latestPayment.getTxRef());
                webhookEventService.updateOutcome(adapter.getGatewayName(), payloadHash, "ALREADY_PAID");
                return "already_paid";
            }

            if (currentStatus == PaymentStatus.EXPIRED) {
                log.warn("Late payment received for expired transaction {}. Adding to review queue.", latestPayment.getTxRef());
                paymentReviewQueueRepository.save(PaymentReviewQueue.builder()
                        .payment(latestPayment)
                        .txRef(latestPayment.getTxRef())
                        .reason("LATE_PAYMENT")
                        .details("PAID webhook received after payment had expired")
                        .status("OPEN")
                        .build());

                if (notificationCenterService != null && latestPayment.getSchool() != null) {
                    notificationCenterService.createNotification(
                            latestPayment.getSchool().getId(),
                            "PAYMENT_REVIEW",
                            "Late Payment Received",
                            String.format("Late payment received for expired transaction %s. Please review in Payment Reviews.",
                                    latestPayment.getTxRef()),
                            latestPayment.getId(),
                            "PAYMENT"
                    );
                }
                webhookEventService.updateOutcome(adapter.getGatewayName(), payloadHash, "LATE_PAYMENT_QUEUED");
                return "late_payment_queued";
            }

            if (currentStatus == PaymentStatus.FAILED || currentStatus == PaymentStatus.CANCELLED) {
                log.warn("Paid webhook arrived for payment {} in state {}. Adding to review queue.",
                        latestPayment.getTxRef(), currentStatus);
                paymentReviewQueueRepository.save(PaymentReviewQueue.builder()
                        .payment(latestPayment)
                        .txRef(latestPayment.getTxRef())
                        .reason("STATUS_CONFLICT")
                        .details("PAID webhook received for payment in " + currentStatus + " status")
                        .status("OPEN")
                        .build());
                webhookEventService.updateOutcome(adapter.getGatewayName(), payloadHash, "STATUS_CONFLICT_QUEUED");
                return "status_conflict_queued";
            }

            // Normal transition: PENDING -> PAID (PaymentStateMachine re-reads under pessimistic row lock)
            paymentStateMachine.transition(latestPayment, PaymentStatus.PAID, PaymentTransitionSource.WEBHOOK,
                    "Webhook payment confirmed by " + adapter.getGatewayName());

            if (schoolPayMetrics != null) {
                schoolPayMetrics.recordPayment(payment.getPaymentMethod(), payment.getAmount());
            }

            if (payment.getStudent() != null) {
                String parentPhone = payment.getStudent().getParentPhone();
                if (parentPhone != null && !parentPhone.isBlank() && notificationService != null) {
                    BigDecimal remainingBalance = null;
                    if (payment.getCharge() != null) {
                        remainingBalance = payment.getCharge().getAmountDue().subtract(payment.getCharge().getAmountPaid()).max(BigDecimal.ZERO);
                    }
                    CalendarType calType = payment.getSchool() != null && payment.getSchool().getCalendarType() != null
                            ? payment.getSchool().getCalendarType()
                            : CalendarType.ETHIOPIAN;
                    String period = EthiopianCalendarUtil.formatPeriod(payment.getMonth(), payment.getYear(), calType, "en");
                    notificationService.sendPaymentConfirmation(
                            parentPhone,
                            payment.getStudent().getFullName(),
                            payment.getAmount(),
                            payment.getFeeType() != null ? payment.getFeeType().getName() : "School Fee",
                            period,
                            payment.getTxRef(),
                            remainingBalance
                    );
                }
            }

            if (notificationCenterService != null && payment.getSchool() != null) {
                notificationCenterService.createNotification(
                        payment.getSchool().getId(),
                        "PAYMENT_RECEIVED",
                        adapter.getGatewayName() + " Payment Confirmed",
                        String.format("%s paid ETB %.2f for %s via %s",
                                payment.getStudent() != null ? payment.getStudent().getFullName() : "Student",
                                payment.getAmount(),
                                payment.getFeeType() != null ? payment.getFeeType().getName() : "Fee",
                                adapter.getGatewayName()),
                        payment.getId(),
                        "PAYMENT"
                );
            }

            if (dashboardService != null) {
                if (schoolId != null) {
                    dashboardService.evictDashboardCache(schoolId);
                } else {
                    dashboardService.evictDashboardCache();
                }
            }

            webhookEventService.updateOutcome(adapter.getGatewayName(), payloadHash, "PROCESSED_PAID");
            return "success";

        } else if ("FAILED".equalsIgnoreCase(result.getStatus())) {
            PaymentStatus currentStatus = paymentStateMachine.parseStatus(payment.getStatus());
            if (currentStatus == PaymentStatus.PENDING) {
                paymentStateMachine.transition(payment, PaymentStatus.FAILED, PaymentTransitionSource.WEBHOOK,
                        "Webhook reported failure from " + adapter.getGatewayName());
            }
            webhookEventService.updateOutcome(adapter.getGatewayName(), payloadHash, "PROCESSED_FAILED");
            return "failed_recorded";
        }

        webhookEventService.updateOutcome(adapter.getGatewayName(), payloadHash, "IGNORED_STATUS");
        return "ignored";
        } finally {
            com.schoolpay.util.TenantContext.clear();
        }
    }

    public String computeSha256(String input) {
        if (input == null) {
            input = "";
        }
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new RuntimeException("SHA-256 algorithm not available", e);
        }
    }

    private String getMonthName(Integer month) {
        if (month == null || month < 1 || month > 12) {
            return "Month " + month;
        }
        return Month.of(month)
                .getDisplayName(TextStyle.FULL, Locale.ENGLISH);
    }
}
