package com.schoolpay.service;

import com.schoolpay.config.PaymentConfig;
import com.schoolpay.dto.SubscriptionPaymentInitResponse;
import com.schoolpay.dto.SubscriptionPaymentRequest;
import com.schoolpay.dto.SubscriptionResponse;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.model.Admin;
import com.schoolpay.model.School;
import com.schoolpay.model.Subscription;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.SubscriptionRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.schoolpay.annotation.CrossTenantAccess;

@Service
@Slf4j
@CrossTenantAccess(reason = "Cross-tenant subscription payments and gateway webhook resolution")
public class SubscriptionPaymentService {

    @Autowired
    private SubscriptionRepository subscriptionRepository;

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired
    private AdminRepository adminRepository;

    @Autowired
    private PaymentConfig paymentConfig;

    @Autowired
    private SubscriptionService subscriptionService;

    @Autowired(required = false)
    private NotificationCenterService notificationCenterService;

    @Autowired(required = false)
    private NotificationService notificationService;

    @Autowired(required = false)
    private SchoolService schoolService;

    @Transactional
    public SubscriptionPaymentInitResponse initiateSubscriptionPayment(
            SubscriptionPaymentRequest request, Long schoolId) {

        Subscription subscription = subscriptionRepository.findById(request.getSubscriptionId())
                .orElseThrow(() -> new ResourceNotFoundException("Subscription not found"));

        if (subscription.getSchool() == null || !subscription.getSchool().getId().equals(schoolId)) {
            throw new TenantAccessException("Unauthorized access to subscription");
        }

        if ("PAID".equalsIgnoreCase(subscription.getStatus())) {
            throw new RuntimeException("This subscription is already paid");
        }

        // Format: SPY-{schoolId}-{subscriptionId}-{uuid8}
        String uuid8 = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        String txRef = String.format("SPY-%d-%d-%s", schoolId, subscription.getId(), uuid8);

        // Store in dedicated column
        subscription.setSubscriptionTxRef(txRef);
        subscriptionRepository.save(subscription);

        boolean sandbox = paymentConfig.isSandboxMode();
        String checkoutUrl = String.format(
                "http://localhost:5173/admin/subscription/payment/sandbox?txRef=%s&amount=%s",
                txRef,
                subscription.getAmount()
        );

        String period = subscriptionService.getBillingPeriod(
                subscription.getBillingMonth(), subscription.getBillingYear());

        log.info("Subscription payment initiated: txRef={}, schoolId={}, amount={}",
                txRef, schoolId, subscription.getAmount());

        return SubscriptionPaymentInitResponse.builder()
                .txRef(txRef)
                .checkoutUrl(checkoutUrl)
                .amount(subscription.getAmount())
                .currency("ETB")
                .period(period)
                .schoolName(subscription.getSchool().getName())
                .paymentMethod(request.getPaymentMethod())
                .status("PENDING")
                .sandboxMode(sandbox)
                .subscriptionId(subscription.getId())
                .build();
    }

    @com.schoolpay.annotation.CrossTenantAccess(reason = "Processes subscription payment webhook by txRef without JWT")
    @Transactional
    public SubscriptionResponse confirmSubscriptionPayment(String txRef) {
        // Use dedicated column first, fallback to legacy notes-based lookup
        Optional<Subscription> byTxRef = subscriptionRepository.findBySubscriptionTxRef(txRef);
        Subscription subscription = byTxRef.orElseGet(() -> subscriptionRepository
                .findByNotesContaining(txRef)
                .orElseThrow(() -> new ResourceNotFoundException("Subscription payment not found for txRef: " + txRef)));

        try {
            if (subscription.getSchool() != null) {
                com.schoolpay.util.TenantContext.setCurrentSchoolId(subscription.getSchool().getId());
            }

            // Idempotency check (from Step 1)
            if ("PAID".equalsIgnoreCase(subscription.getStatus())) {
                log.info("Subscription {} already paid. Ignoring duplicate webhook.", subscription.getId());
                return subscriptionService.toResponse(subscription);
            }

            subscription.setStatus("PAID");
            subscription.setPaidAt(LocalDateTime.now());

        School school = subscription.getSchool();
        school.setSubscriptionStatus("ACTIVE");

        // subscriptionEndDate = last day of next month
        YearMonth nextMonth = YearMonth.of(subscription.getBillingYear(), subscription.getBillingMonth()).plusMonths(1);
        LocalDate candidateEndDate = nextMonth.atEndOfMonth();
        LocalDate nowNextMonthEnd = YearMonth.now().plusMonths(1).atEndOfMonth();
        LocalDate endDate = candidateEndDate.isAfter(nowNextMonthEnd) ? candidateEndDate : nowNextMonthEnd;
        school.setSubscriptionEndDate(endDate);

        schoolRepository.save(school);
        subscriptionRepository.save(subscription);

        if (schoolService != null) {
            schoolService.evictSchoolCache(school.getId());
        }

        subscriptionService.convertTrialToPaid(school.getId(), subscription.getId());

        String period = subscriptionService.getBillingPeriod(
                subscription.getBillingMonth(), subscription.getBillingYear());

        // In-app notification
        if (notificationCenterService != null) {
            try {
                notificationCenterService.createNotification(
                        school.getId(),
                        "SUBSCRIPTION",
                        "Subscription Confirmed",
                        "Subscription payment confirmed for " + period,
                        subscription.getId(),
                        "SUBSCRIPTION"
                );
            } catch (Exception e) {
                log.warn("Failed to create in-app notification: {}", e.getMessage());
            }
        }

        // Send SMS to school admins
        if (notificationService != null && adminRepository != null) {
            try {
                List<Admin> admins = adminRepository.findBySchoolId(school.getId());
                for (Admin admin : admins) {
                    if (admin.getPhone() != null && !admin.getPhone().isBlank()) {
                        notificationService.sendSms(
                                admin.getPhone(),
                                "SchoolPay: Your subscription for " + period + " has been confirmed. Thank you!",
                                "subscription_confirmation"
                        );
                    }
                }
            } catch (Exception e) {
                log.warn("Failed to send subscription confirmation SMS: {}", e.getMessage());
            }
        }

        log.info("Subscription payment confirmed: txRef={}, schoolId={}, period={}",
                txRef, school.getId(), period);

        return subscriptionService.toResponse(subscription);
        } finally {
            com.schoolpay.util.TenantContext.clear();
        }
    }

    @Autowired(required = false)
    private com.schoolpay.gateway.GatewayRegistry gatewayRegistry;

    @Autowired(required = false)
    private com.schoolpay.repository.WebhookEventRepository webhookEventRepository;

    @Autowired(required = false)
    private com.schoolpay.service.PaymentProcessingService paymentProcessingService;

    @Autowired(required = false)
    private com.fasterxml.jackson.databind.ObjectMapper objectMapper;

    @Transactional
    public void handleWebhook(String rawPayload, java.util.Map<String, String> headers, String txRefParam) {
        String gatewayName = "TELEBIRR"; // Default gateway for subscriptions
        if (rawPayload == null) {
            rawPayload = "";
        }

        // 1. Signature verification when not sandbox
        if (!paymentConfig.isSandboxMode()) {
            if (gatewayRegistry != null) {
                com.schoolpay.gateway.PaymentGatewayAdapter adapter = gatewayRegistry.getAdapterByGatewayName(gatewayName);
                if (adapter != null && !adapter.verifyWebhookSignature(rawPayload, headers)) {
                    log.warn("Subscription webhook signature verification failed");
                    throw new com.schoolpay.exception.UnauthorizedException("Invalid subscription webhook signature");
                }
            } else {
                String sig = headers.getOrDefault("X-Telebirr-Signature", headers.get("x-telebirr-signature"));
                if (sig == null || sig.isBlank()) {
                    throw new com.schoolpay.exception.UnauthorizedException("Missing subscription webhook signature");
                }
            }
        }

        // 2. Replay protection
        String payloadHash = paymentProcessingService != null
                ? paymentProcessingService.computeSha256(rawPayload)
                : String.valueOf(rawPayload.hashCode());

        if (webhookEventRepository != null && webhookEventRepository.existsByGatewayAndPayloadHash("SUBSCRIPTION", payloadHash)) {
            log.info("Duplicate subscription webhook payload ignored (hash: {})", payloadHash);
            return;
        }

        // 3. Resolve txRef
        String reference = txRefParam;
        if ((reference == null || reference.isBlank()) && !rawPayload.isBlank()) {
            try {
                if (objectMapper != null) {
                    com.schoolpay.dto.WebhookPayload payload = objectMapper.readValue(rawPayload, com.schoolpay.dto.WebhookPayload.class);
                    if (payload != null && payload.getTxRef() != null) {
                        reference = payload.getTxRef();
                    }
                }
            } catch (Exception e) {
                log.warn("Failed to parse subscription webhook JSON: {}", e.getMessage());
            }
        }

        if (reference == null || reference.isBlank()) {
            throw new IllegalArgumentException("Transaction reference required for subscription webhook");
        }

        confirmSubscriptionPayment(reference);

        if (webhookEventRepository != null) {
            try {
                webhookEventRepository.save(com.schoolpay.model.WebhookEvent.builder()
                        .gateway("SUBSCRIPTION")
                        .payloadHash(payloadHash)
                        .receivedAt(LocalDateTime.now())
                        .processedAt(LocalDateTime.now())
                        .outcome("PROCESSED_PAID")
                        .build());
            } catch (Exception e) {
                log.warn("Failed to record subscription webhook event: {}", e.getMessage());
            }
        }
    }

    @Transactional(readOnly = true)
    public SubscriptionResponse getSubscriptionPaymentStatus(String txRef, Long schoolId) {
        // Use dedicated column with fallback
        Optional<Subscription> byTxRef = subscriptionRepository.findBySubscriptionTxRef(txRef);
        Subscription subscription = byTxRef.orElseGet(() -> subscriptionRepository
                .findByNotesContaining(txRef)
                .orElseThrow(() -> new ResourceNotFoundException("Payment not found")));

        if (subscription.getSchool() == null || !subscription.getSchool().getId().equals(schoolId)) {
            throw new TenantAccessException("Access denied");
        }

        return subscriptionService.toResponse(subscription);
    }
}
