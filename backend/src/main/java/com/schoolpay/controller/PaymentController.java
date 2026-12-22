package com.schoolpay.controller;

import com.schoolpay.config.PaymentConfig;
import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.InitiatePaymentRequest;
import com.schoolpay.dto.PaymentInitResponse;
import com.schoolpay.dto.PaymentQuoteResponse;
import com.schoolpay.dto.PaymentRailsResponse;
import com.schoolpay.dto.PaymentResponse;
import com.schoolpay.dto.WebhookPayload;
import com.schoolpay.service.CbePaymentService;
import com.schoolpay.service.ChapaPaymentService;
import com.schoolpay.service.TelebirrPaymentService;
import com.schoolpay.util.SecurityUtil;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@RestController
@RequestMapping("/api/payments")
@RequiredArgsConstructor
public class PaymentController {

    private final ChapaPaymentService chapaPaymentService;
    private final TelebirrPaymentService telebirrPaymentService;
    private final CbePaymentService cbePaymentService;
    private final PaymentConfig paymentConfig;
    private final SecurityUtil securityUtil;

    @GetMapping("/rails")
    public ResponseEntity<ApiResponse<PaymentRailsResponse>> getPaymentRails() {
        return ResponseEntity.ok(ApiResponse.success(
                chapaPaymentService.getPaymentRails(),
                "Payment rails retrieved successfully"));
    }

    @GetMapping("/quote")
    public ResponseEntity<ApiResponse<PaymentQuoteResponse>> quotePayment(
            @RequestParam Long studentId,
            @RequestParam Long feeTypeId,
            @RequestParam Integer month,
            @RequestParam Integer year,
            @RequestParam(required = false) BigDecimal amount,
            @RequestParam(required = false, defaultValue = "CHAPA") String paymentMethod) {
        Long parentId = securityUtil.getCurrentParentId();
        PaymentQuoteResponse quote = chapaPaymentService.quotePayment(
                studentId, feeTypeId, month, year, amount, paymentMethod, parentId);
        return ResponseEntity.ok(ApiResponse.success(quote, "Payment quote calculated successfully"));
    }

    @PostMapping("/initiate")
    public ResponseEntity<ApiResponse<PaymentInitResponse>> initiatePayment(
            @Valid @RequestBody InitiatePaymentRequest request) {
        if (paymentConfig.isInitiationPaused()) {
            return ResponseEntity.status(503).body(ApiResponse.error(
                    "New online payments are paused. Check payment history before retrying."));
        }
        Long parentId = securityUtil.getCurrentParentId();
        String method = request.getPaymentMethod();

        PaymentInitResponse response;
        if (method == null || method.isBlank() || "CHAPA".equalsIgnoreCase(method.trim())) {
            response = chapaPaymentService.initiatePayment(request, parentId);
        } else if ("TELEBIRR".equalsIgnoreCase(method.trim())) {
            if (!paymentConfig.isTelebirrEnabled()) {
                throw new IllegalStateException("Telebirr direct checkout is currently disabled. Please pay using Chapa.");
            }
            response = telebirrPaymentService.initiatePayment(request, parentId);
        } else if ("CBE".equalsIgnoreCase(method.trim()) || "CBE_BIRR".equalsIgnoreCase(method.trim())) {
            if (!paymentConfig.isCbeEnabled()) {
                throw new IllegalStateException("CBE Birr direct checkout is currently disabled. Please pay using Chapa.");
            }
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
        PaymentResponse response = chapaPaymentService.checkPaymentStatus(txRef, parentId);
        return ResponseEntity.ok(ApiResponse.success(response, "Payment status retrieved successfully"));
    }

    @PostMapping("/webhook/chapa")
    public ResponseEntity<String> chapaWebhook(
            @RequestBody(required = false) String rawPayload,
            @RequestHeader java.util.Map<String, String> headers) {
        if (rawPayload == null || rawPayload.isBlank()) {
            return ResponseEntity.badRequest().body("Empty payload");
        }
        chapaPaymentService.handleWebhook(rawPayload, headers);
        return ResponseEntity.ok("success");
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

    @PostMapping("/sandbox/confirm/chapa/{txRef}")
    public ResponseEntity<String> chapaSandboxConfirm(@PathVariable String txRef) {
        if (!paymentConfig.isChapaSandboxMode()) {
            return ResponseEntity.status(404).body("Chapa sandbox mode is disabled");
        }
        chapaPaymentService.confirmSandbox(txRef);
        return ResponseEntity.ok("Payment confirmed in Chapa sandbox mode");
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
