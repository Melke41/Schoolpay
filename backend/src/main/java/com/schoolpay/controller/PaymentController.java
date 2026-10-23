package com.schoolpay.controller;

import com.schoolpay.config.PaymentConfig;
import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.InitiatePaymentRequest;
import com.schoolpay.dto.PaymentInitResponse;
import com.schoolpay.dto.PaymentResponse;
import com.schoolpay.dto.WebhookPayload;
import com.schoolpay.service.CbePaymentService;
import com.schoolpay.service.TelebirrPaymentService;
import com.schoolpay.util.SecurityUtil;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;

@RestController
@RequestMapping("/api/payments")
@RequiredArgsConstructor
public class PaymentController {

    private final TelebirrPaymentService telebirrPaymentService;
    private final CbePaymentService cbePaymentService;
    private final PaymentConfig paymentConfig;
    private final SecurityUtil securityUtil;

    @PostMapping("/initiate")
    public ResponseEntity<ApiResponse<PaymentInitResponse>> initiatePayment(
            @Valid @RequestBody InitiatePaymentRequest request) {
        Long parentId = securityUtil.getCurrentParentId();
        String method = request.getPaymentMethod();

        PaymentInitResponse response;
        if (method == null || "TELEBIRR".equalsIgnoreCase(method)) {
            response = telebirrPaymentService.initiatePayment(request, parentId);
        } else if ("CBE".equalsIgnoreCase(method)) {
            response = cbePaymentService.initiatePayment(request, parentId);
        } else {
            throw new IllegalArgumentException("Unsupported payment method: " + method);
        }

        return ResponseEntity.ok(ApiResponse.success(response, "Payment initiated successfully"));
    }

    @GetMapping("/status/{txRef}")
    public ResponseEntity<ApiResponse<PaymentResponse>> checkPaymentStatus(
            @PathVariable String txRef) {
        Long parentId = securityUtil.getCurrentParentId();
        PaymentResponse response = telebirrPaymentService.checkPaymentStatus(txRef, parentId);
        return ResponseEntity.ok(ApiResponse.success(response, "Payment status retrieved successfully"));
    }

    @PostMapping("/webhook/telebirr")
    public ResponseEntity<String> telebirrWebhook(
            @RequestBody(required = false) String rawPayload,
            @RequestHeader java.util.Map<String, String> headers) {
        if (rawPayload == null || rawPayload.isBlank()) {
            return ResponseEntity.badRequest().body("Empty payload");
        }
        telebirrPaymentService.handleWebhook(rawPayload, headers);
        return ResponseEntity.ok("success");
    }

    @PostMapping("/webhook/cbe")
    public ResponseEntity<String> cbeWebhook(
            @RequestBody(required = false) String rawPayload,
            @RequestHeader java.util.Map<String, String> headers) {
        if (rawPayload == null || rawPayload.isBlank()) {
            return ResponseEntity.badRequest().body("Empty payload");
        }
        cbePaymentService.handleWebhook(rawPayload, headers);
        return ResponseEntity.ok("success");
    }

    @PostMapping("/sandbox/confirm/{txRef}")
    public ResponseEntity<String> sandboxConfirm(@PathVariable String txRef) {
        if (!paymentConfig.isSandboxMode()) {
            return ResponseEntity.status(404).body("Sandbox mode is disabled");
        }

        // Build a mock webhook payload
        WebhookPayload payload = WebhookPayload.builder()
                .txRef(txRef)
                .status("SUCCESS")
                .outTradeNo("SANDBOX-" + System.currentTimeMillis())
                .timestamp(LocalDateTime.now().toString())
                .build();

        telebirrPaymentService.handleWebhook(payload);

        return ResponseEntity.ok("Payment confirmed in sandbox mode");
    }

    @PostMapping("/sandbox/confirm/cbe/{txRef}")
    public ResponseEntity<String> cbeSandboxConfirm(@PathVariable String txRef) {
        if (!paymentConfig.isCbeSandboxMode()) {
            return ResponseEntity.status(404).body("CBE sandbox mode is disabled");
        }

        // Build a mock webhook payload
        WebhookPayload payload = WebhookPayload.builder()
                .txRef(txRef)
                .status("SUCCESS")
                .outTradeNo("CBE-SANDBOX-" + System.currentTimeMillis())
                .timestamp(LocalDateTime.now().toString())
                .build();

        cbePaymentService.handleWebhook(payload);

        return ResponseEntity.ok("Payment confirmed in CBE sandbox mode");
    }
}
