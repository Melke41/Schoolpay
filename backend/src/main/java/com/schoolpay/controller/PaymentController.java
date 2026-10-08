package com.schoolpay.controller;

import com.schoolpay.config.PaymentConfig;
import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.InitiatePaymentRequest;
import com.schoolpay.dto.PaymentInitResponse;
import com.schoolpay.dto.PaymentResponse;
import com.schoolpay.dto.WebhookPayload;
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
    private final PaymentConfig paymentConfig;
    private final SecurityUtil securityUtil;

    @PostMapping("/initiate")
    public ResponseEntity<ApiResponse<PaymentInitResponse>> initiatePayment(
            @Valid @RequestBody InitiatePaymentRequest request) {
        Long parentId = securityUtil.getCurrentParentId();
        PaymentInitResponse response = telebirrPaymentService.initiatePayment(request, parentId);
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
    public ResponseEntity<String> telebirrWebhook(@RequestBody WebhookPayload payload) {
        telebirrPaymentService.handleWebhook(payload);
        return ResponseEntity.ok("success");
    }

    @PostMapping("/sandbox/confirm/{txRef}")
    public ResponseEntity<String> sandboxConfirm(@PathVariable String txRef) {
        if (!paymentConfig.isSandboxMode()) {
            return ResponseEntity.status(403).body("Sandbox mode is disabled");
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
}
