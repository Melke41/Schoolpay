package com.schoolpay.service;

import com.schoolpay.config.PaymentConfig;
import com.schoolpay.dto.SubscriptionPaymentInitResponse;
import com.schoolpay.dto.SubscriptionPaymentRequest;
import com.schoolpay.dto.SubscriptionResponse;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.gateway.ChapaGatewayAdapter;
import com.schoolpay.gateway.GatewayStatusResult;
import com.schoolpay.gateway.GatewayWebhookResult;
import com.schoolpay.gateway.PaymentInitResult;
import com.schoolpay.gateway.PaymentInitiationRequest;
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

        if (EnrollmentPricing.free(subscription.getSchool(), com.schoolpay.fee.DueDateCalculator.getTodayInAddis())) {
            throw new IllegalArgumentException("Trial active. No payment required.");
        }
        if ("PAID".equalsIgnoreCase(subscription.getStatus())) {
            throw new RuntimeException("This subscription is already paid");
        }

        // Format: SPY-{schoolId}-{subscriptionId}-{uuid8}
        String uuid8 = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        String txRef = String.format("SPY-%d-%d-%s", schoolId, subscription.getId(), uuid8);

        String requestedMethod = (request.getPaymentMethod() == null || request.getPaymentMethod().isBlank())
                ? "CHAPA"
                : request.getPaymentMethod().trim().toUpperCase(java.util.Locale.ROOT);

        if ("TELEBIRR".equals(requestedMethod) && !paymentConfig.isTelebirrEnabled()) {
            throw new IllegalStateException("Direct Telebirr subscription rail is disabled. Please pay via Chapa.");
        }
        if ("CBE".equals(requestedMethod) && !paymentConfig.isCbeEnabled()) {
            throw new IllegalStateException("Direct CBE subscription rail is disabled. Please pay via Chapa.");
        }
        if (!"CHAPA".equals(requestedMethod) && !"TELEBIRR".equals(requestedMethod) && !"CBE".equals(requestedMethod)) {
            throw new IllegalArgumentException("Unsupported payment method: " + requestedMethod);
        }

        // Store in dedicated column
        subscription.setSubscriptionTxRef(txRef);
        subscriptionRepository.save(subscription);

        String period = subscriptionService.getBillingPeriod(
                subscription.getBillingMonth(), subscription.getBillingYear());

        PaymentInitResult initResult;
        if ("CHAPA".equals(requestedMethod) && chapaGatewayAdapter != null) {
            initResult = chapaGatewayAdapter.initiate(PaymentInitiationRequest.builder()
                    .txRef(txRef)
                    .amount(subscription.getAmount())
                    .schoolId(schoolId)
                    .feeTypeName("Subscription " + period)
                    .returnUrl(paymentConfig.getChapaSubscriptionReturnUrl())
                    .notifyUrl(paymentConfig.getChapaSubscriptionCallbackUrl())
                    .paymentMethod("CHAPA")
                    .customerFirstName(subscription.getSchool().getName())
                    .customerLastName("School")
                    .customerPhone(subscription.getSchool().getPhone())
                    .build());
        } else {
            com.schoolpay.gateway.PaymentGatewayAdapter adapter = gatewayRegistry != null
                    ? gatewayRegistry.getAdapter(requestedMethod)
                    : null;
            if (adapter == null) {
                throw new IllegalStateException("Payment gateway adapter not available for " + requestedMethod);
            }
            initResult = adapter.initiate(PaymentInitiationRequest.builder()
                    .txRef(txRef)
                    .amount(subscription.getAmount())
                    .schoolId(schoolId)
                    .feeTypeName("Subscription " + period)
                    .returnUrl(paymentConfig.getChapaSubscriptionReturnUrl())
                    .notifyUrl(paymentConfig.getChapaSubscriptionCallbackUrl())
                    .paymentMethod(requestedMethod)
                    .build());
        }

        log.info("Subscription payment initiated: txRef={}, schoolId={}, method={}, amount={}",
                txRef, schoolId, requestedMethod, subscription.getAmount());

        return SubscriptionPaymentInitResponse.builder()
                .txRef(txRef)
                .checkoutUrl(initResult.getCheckoutUrl())
                .amount(subscription.getAmount())
                .currency("ETB")
                .period(period)
                .schoolName(subscription.getSchool().getName())
                .paymentMethod(requestedMethod)
                .status("PENDING")
                .sandboxMode(initResult.isSandboxMode())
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
    private ChapaGatewayAdapter chapaGatewayAdapter;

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
        if (rawPayload == null) {
            rawPayload = "";
        }

        boolean hasChapaSig = headers != null && (headers.containsKey("x-chapa-signature")
                || headers.containsKey("X-Chapa-Signature")
                || headers.containsKey("chapa-signature")
                || headers.containsKey("Chapa-Signature"));
        boolean hasTelebirrSig = headers != null && (headers.containsKey("X-Telebirr-Signature")
                || headers.containsKey("x-telebirr-signature"));
        com.schoolpay.gateway.PaymentGatewayAdapter adapter = null;
        if (hasTelebirrSig || (!paymentConfig.isSandboxMode() && paymentConfig.isChapaSandboxMode() && !hasChapaSig)) {
            adapter = gatewayRegistry != null ? gatewayRegistry.getAdapterByGatewayName("TELEBIRR") : null;
        } else if (chapaGatewayAdapter != null) {
            adapter = chapaGatewayAdapter;
        } else if (gatewayRegistry != null) {
            adapter = gatewayRegistry.getAdapterByGatewayName("CHAPA");
        }

        // 1. Signature verification when not sandbox
        if (!paymentConfig.isChapaSandboxMode() || !paymentConfig.isSandboxMode()) {
            if (adapter == null || !adapter.verifyWebhookSignature(rawPayload, headers)) {
                log.warn("Subscription webhook signature verification failed");
                throw new com.schoolpay.exception.UnauthorizedException("Invalid subscription webhook signature");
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
        if ((reference == null || reference.isBlank()) && adapter != null && !rawPayload.isBlank()) {
            GatewayWebhookResult parsed = adapter.parseWebhook(rawPayload, headers);
            if (parsed != null && parsed.getTxRef() != null && !parsed.getTxRef().isBlank()) {
                reference = parsed.getTxRef();
            }
        }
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

        // 4. Server-side verify when live Chapa mode
        if (!paymentConfig.isChapaSandboxMode() && chapaGatewayAdapter != null) {
            GatewayStatusResult verified = chapaGatewayAdapter.queryStatus(reference);
            if (verified == null || !verified.isReachable() || !"PAID".equalsIgnoreCase(verified.getStatus())) {
                log.warn("Subscription Chapa verify did not confirm PAID for txRef={}", reference);
                return;
            }
            if (verified.getTxRef() != null && !verified.getTxRef().equalsIgnoreCase(reference)) {
                log.warn("Subscription Chapa verify tx_ref mismatch: expected {} got {}", reference, verified.getTxRef());
                return;
            }
            if (verified.getCurrency() != null && !"ETB".equalsIgnoreCase(verified.getCurrency())) {
                log.warn("Subscription Chapa verify currency mismatch for {}: {}", reference, verified.getCurrency());
                return;
            }
            Subscription sub = subscriptionRepository.findBySubscriptionTxRef(reference).orElse(null);
            if (sub != null && verified.getAmount() != null && sub.getAmount() != null
                    && sub.getAmount().compareTo(verified.getAmount()) != 0) {
                log.warn("Subscription Chapa verify amount mismatch for {}: expected {} got {}",
                        reference, sub.getAmount(), verified.getAmount());
                return;
            }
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

    @Transactional
    public SubscriptionResponse getSubscriptionPaymentStatus(String txRef, Long schoolId) {
        // Use dedicated column with fallback
        Optional<Subscription> byTxRef = subscriptionRepository.findBySubscriptionTxRef(txRef);
        Subscription subscription = byTxRef.orElseGet(() -> subscriptionRepository
                .findByNotesContaining(txRef)
                .orElseThrow(() -> new ResourceNotFoundException("Payment not found")));

        if (subscription.getSchool() == null || !subscription.getSchool().getId().equals(schoolId)) {
            throw new TenantAccessException("Access denied");
        }

        if ("PENDING".equalsIgnoreCase(subscription.getStatus())
                && !paymentConfig.isChapaSandboxMode()
                && chapaGatewayAdapter != null) {
            GatewayStatusResult verified = chapaGatewayAdapter.queryStatus(txRef);
            if (verified != null && verified.isReachable() && "PAID".equalsIgnoreCase(verified.getStatus())) {
                boolean txMatch = verified.getTxRef() == null || verified.getTxRef().equalsIgnoreCase(txRef);
                boolean currMatch = verified.getCurrency() == null || "ETB".equalsIgnoreCase(verified.getCurrency());
                boolean amtMatch = verified.getAmount() == null || subscription.getAmount() == null
                        || subscription.getAmount().compareTo(verified.getAmount()) == 0;
                if (txMatch && currMatch && amtMatch) {
                    return confirmSubscriptionPayment(txRef);
                }
            }
        }

        return subscriptionService.toResponse(subscription);
    }
}
