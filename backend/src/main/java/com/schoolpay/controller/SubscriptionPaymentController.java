package com.schoolpay.controller;

import com.schoolpay.config.PaymentConfig;
import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.SubscriptionPaymentInitResponse;
import com.schoolpay.dto.SubscriptionPaymentRequest;
import com.schoolpay.dto.SubscriptionResponse;
import com.schoolpay.dto.WebhookPayload;
import com.schoolpay.service.SubscriptionInvoiceService;
import com.schoolpay.service.SubscriptionPaymentService;
import com.schoolpay.service.SubscriptionService;
import com.schoolpay.util.SecurityUtil;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin/subscription")
@RequiredArgsConstructor
@Slf4j
public class SubscriptionPaymentController {

    private final SubscriptionPaymentService subscriptionPaymentService;
    private final SubscriptionInvoiceService subscriptionInvoiceService;
    private final SubscriptionService subscriptionService;
    private final SecurityUtil securityUtil;
    private final PaymentConfig paymentConfig;

    @PostMapping("/pay")
    public ResponseEntity<ApiResponse<SubscriptionPaymentInitResponse>> initiatePayment(
            @Valid @RequestBody SubscriptionPaymentRequest request) {
        if (paymentConfig.isInitiationPaused()) {
            return ResponseEntity.status(503).body(ApiResponse.error(
                    "New online payments are paused. Check payment history before retrying."));
        }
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
    public ResponseEntity<String> webhook(
            @RequestBody(required = false) String rawPayload,
            @RequestHeader java.util.Map<String, String> headers,
            @RequestParam(required = false) String txRef) {
        subscriptionPaymentService.handleWebhook(rawPayload, headers, txRef);
        return ResponseEntity.ok("success");
    }

    @PostMapping("/payment/sandbox/confirm/{txRef}")
    public ResponseEntity<String> sandboxConfirm(@PathVariable String txRef) {
        if (!paymentConfig.isChapaSandboxMode() || !paymentConfig.isSandboxMode()) {
            return ResponseEntity.status(404).body("Sandbox mode is disabled");
        }
        subscriptionPaymentService.confirmSubscriptionPayment(txRef);
        return ResponseEntity.ok("Subscription payment confirmed in sandbox mode");
    }

    // GET /api/admin/subscription/invoice/{subscriptionId}
    @GetMapping("/invoice/{subscriptionId}")
    public ResponseEntity<byte[]> downloadInvoice(@PathVariable Long subscriptionId) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        byte[] pdfBytes = subscriptionInvoiceService.generateInvoice(subscriptionId, schoolId);
        String invoiceNumber = String.format("SP-INV-%06d", subscriptionId);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"SchoolPay-Invoice-" + invoiceNumber + ".pdf\"")
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdfBytes);
    }

    // GET /api/admin/subscription/history
    @GetMapping("/history")
    public ResponseEntity<ApiResponse<List<SubscriptionResponse>>> getSubscriptionHistory() {
        Long schoolId = securityUtil.getCurrentSchoolId();
        List<SubscriptionResponse> history = subscriptionService.getSchoolSubscriptions(schoolId);
        return ResponseEntity.ok(ApiResponse.success(
                history, "Subscription history retrieved"));
    }
}
