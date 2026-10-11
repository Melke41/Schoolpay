package com.schoolpay.controller;

import com.schoolpay.config.PaymentConfig;
import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.SubscriptionPaymentInitResponse;
import com.schoolpay.dto.SubscriptionPaymentRequest;
import com.schoolpay.dto.SubscriptionResponse;
import com.schoolpay.dto.WebhookPayload;
import com.schoolpay.service.SubscriptionPaymentService;
import com.schoolpay.util.SecurityUtil;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/subscription")
@RequiredArgsConstructor
@Slf4j
public class SubscriptionPaymentController {

    private final SubscriptionPaymentService subscriptionPaymentService;
    private final SecurityUtil securityUtil;
    private final PaymentConfig paymentConfig;

    @PostMapping("/pay")
    public ResponseEntity<ApiResponse<SubscriptionPaymentInitResponse>> initiatePayment(
            @Valid @RequestBody SubscriptionPaymentRequest request) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        SubscriptionPaymentInitResponse response =
                subscriptionPaymentService.initiateSubscriptionPayment(request, schoolId);
        return ResponseEntity.ok(ApiResponse.success(response, "Subscription payment initiated successfully"));
    }

    @GetMapping("/payment/status/{txRef}")
    public ResponseEntity<ApiResponse<SubscriptionResponse>> getPaymentStatus(
            @PathVariable String txRef) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        SubscriptionResponse response =
                subscriptionPaymentService.getSubscriptionPaymentStatus(txRef, schoolId);
        return ResponseEntity.ok(ApiResponse.success(response, "Subscription payment status retrieved"));
    }

    @PostMapping("/payment/webhook")
    public ResponseEntity<String> webhook(@RequestBody(required = false) WebhookPayload payload,
                                          @RequestParam(required = false) String txRef) {
        String reference = (payload != null && payload.getTxRef() != null) ? payload.getTxRef() : txRef;
        if (reference == null || reference.isBlank()) {
            return ResponseEntity.badRequest().body("Transaction reference required");
        }
        subscriptionPaymentService.confirmSubscriptionPayment(reference);
        return ResponseEntity.ok("success");
    }

    @PostMapping("/payment/sandbox/confirm/{txRef}")
    public ResponseEntity<String> sandboxConfirm(@PathVariable String txRef) {
        if (!paymentConfig.isSandboxMode()) {
            return ResponseEntity.status(403).body("Sandbox mode is disabled");
        }
        subscriptionPaymentService.confirmSubscriptionPayment(txRef);
        return ResponseEntity.ok("Subscription payment confirmed in sandbox mode");
    }
}
