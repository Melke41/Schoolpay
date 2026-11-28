package com.schoolpay.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.schoolpay.config.PaymentConfig;
import com.schoolpay.repository.PaymentRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Map;

@Component
@RequiredArgsConstructor
@Slf4j
public class TelebirrGatewayAdapter implements PaymentGatewayAdapter {

    private final PaymentConfig paymentConfig;
    private final ObjectMapper objectMapper;
    private final PaymentRepository paymentRepository;

    @Override
    public String getGatewayName() {
        return "TELEBIRR";
    }

    @Override
    public boolean supports(String paymentMethod) {
        return paymentMethod != null && "TELEBIRR".equalsIgnoreCase(paymentMethod.trim());
    }

    @Override
    public PaymentInitResult initiate(PaymentInitiationRequest request) {
        if (!paymentConfig.isTelebirrEnabled()) {
            throw new IllegalStateException("Telebirr direct checkout is currently disabled. Please pay using Chapa.");
        }
        boolean sandbox = paymentConfig.isSandboxMode();
        String checkoutUrl;

        if (sandbox) {
            checkoutUrl = String.format("http://localhost:5173/parent/payment/sandbox?txRef=%s&amount=%s",
                    request.getTxRef(), request.getAmount());
        } else {
            // TODO(GATEWAY-DOCS: Obtain official Telebirr payment initiation endpoint, RSA/AES payload encryption, and merchant parameters)
            checkoutUrl = paymentConfig.getReturnUrl() + "?txRef=" + request.getTxRef();
        }

        return PaymentInitResult.builder()
                .checkoutUrl(checkoutUrl)
                .txRef(request.getTxRef())
                .amount(request.getAmount())
                .currency("ETB")
                .sandboxMode(sandbox)
                .build();
    }

    @Override
    public boolean verifyWebhookSignature(String payload, Map<String, String> headers) {
        // In sandbox mode, signature check may be bypassed ONLY when TELEBIRR_SANDBOX is true
        if (paymentConfig.isSandboxMode()) {
            return true;
        }

        // In production, signature verification is strictly enforced
        // TODO(GATEWAY-DOCS: Confirm Telebirr official signature header key, hashing algorithm (HMAC-SHA256 vs RSA-SHA256), and public key)
        String signatureHeader = findHeader(headers, "X-Telebirr-Signature", "Signature", "X-Signature");
        if (signatureHeader == null || signatureHeader.isBlank()) {
            log.warn("Telebirr webhook rejected: Missing signature header in production mode");
            return false;
        }

        try {
            String secretKey = paymentConfig.getAppKey();
            if (secretKey == null || secretKey.isBlank()) {
                log.error("Telebirr app key is not configured for signature verification");
                return false;
            }

            Mac hmac = Mac.getInstance("HmacSHA256");
            SecretKeySpec secretKeySpec = new SecretKeySpec(secretKey.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
            hmac.init(secretKeySpec);
            byte[] hash = hmac.doFinal(payload != null ? payload.getBytes(StandardCharsets.UTF_8) : new byte[0]);
            String calculatedHex = HexFormat.of().formatHex(hash);

            return MessageDigest.isEqual(
                    calculatedHex.toLowerCase().getBytes(StandardCharsets.UTF_8),
                    signatureHeader.trim().toLowerCase().getBytes(StandardCharsets.UTF_8)
            );
        } catch (Exception e) {
            log.error("Error computing Telebirr webhook signature: {}", e.getMessage());
            return false;
        }
    }

    @Override
    public GatewayWebhookResult parseWebhook(String payload, Map<String, String> headers) {
        try {
            JsonNode root = objectMapper.readTree(payload);

            String txRef = root.hasNonNull("txRef") ? root.get("txRef").asText() : null;
            if (txRef == null && root.hasNonNull("outTradeNo")) {
                txRef = root.get("outTradeNo").asText();
            }

            String status = "PENDING";
            if (root.hasNonNull("status")) {
                String rawStatus = root.get("status").asText();
                if ("SUCCESS".equalsIgnoreCase(rawStatus) || "PAID".equalsIgnoreCase(rawStatus) || "200".equals(rawStatus)) {
                    status = "SUCCESS";
                } else if ("FAILED".equalsIgnoreCase(rawStatus) || "FAILURE".equalsIgnoreCase(rawStatus)) {
                    status = "FAILED";
                }
            } else if (root.hasNonNull("tradeStatus")) {
                String rawStatus = root.get("tradeStatus").asText();
                if ("SUCCESS".equalsIgnoreCase(rawStatus) || "COMPLETED".equalsIgnoreCase(rawStatus) || "PAID".equalsIgnoreCase(rawStatus)) {
                    status = "SUCCESS";
                } else if ("FAILED".equalsIgnoreCase(rawStatus) || "FAILURE".equalsIgnoreCase(rawStatus)) {
                    status = "FAILED";
                }
            }

            BigDecimal amount = null;
            if (root.hasNonNull("amount")) {
                amount = new BigDecimal(root.get("amount").asText());
            } else if (root.hasNonNull("totalAmount")) {
                amount = new BigDecimal(root.get("totalAmount").asText());
            }

            String eventId = root.hasNonNull("eventId") ? root.get("eventId").asText() : null;
            if (eventId == null && root.hasNonNull("tradeNo")) {
                eventId = root.get("tradeNo").asText();
            }
            if (eventId == null && root.hasNonNull("outTradeNo")) {
                eventId = root.get("outTradeNo").asText();
            }

            String outTradeNo = root.hasNonNull("outTradeNo") ? root.get("outTradeNo").asText() : null;

            return GatewayWebhookResult.builder()
                    .txRef(txRef)
                    .status(status)
                    .amount(amount)
                    .eventId(eventId)
                    .outTradeNo(outTradeNo)
                    .rawPayload(payload)
                    .signatureValid(verifyWebhookSignature(payload, headers))
                    .gatewayName(getGatewayName())
                    .build();
        } catch (Exception e) {
            log.error("Failed to parse Telebirr webhook JSON: {}", e.getMessage());
            return GatewayWebhookResult.builder()
                    .gatewayName(getGatewayName())
                    .status("FAILED")
                    .rawPayload(payload)
                    .signatureValid(false)
                    .build();
        }
    }

    @Override
    public GatewayStatusResult queryStatus(String txRef) {
        if (paymentConfig.isSandboxMode()) {
            if (txRef != null && txRef.contains("PAID-ON-GATEWAY")) {
                return GatewayStatusResult.builder()
                        .txRef(txRef)
                        .status("PAID")
                        .reachable(true)
                        .message("Simulated PAID on gateway")
                        .build();
            }
            if (txRef != null && txRef.contains("FAILED-ON-GATEWAY")) {
                return GatewayStatusResult.builder()
                        .txRef(txRef)
                        .status("FAILED")
                        .reachable(true)
                        .message("Simulated FAILED on gateway")
                        .build();
            }

            // In sandbox, query the local database status so tests and dev run end-to-end
            return paymentRepository.findByTxRef(txRef)
                    .map(p -> GatewayStatusResult.builder()
                            .txRef(txRef)
                            .status(p.getStatus())
                            .amount(p.getAmount())
                            .paidAt(p.getPaidAt())
                            .gatewayReference("MOCK-TB-" + txRef)
                            .reachable(true)
                            .message("Sandbox query status")
                            .build())
                    .orElseGet(() -> GatewayStatusResult.builder()
                            .txRef(txRef)
                            .status("UNKNOWN")
                            .reachable(true)
                            .message("TxRef not found locally in sandbox")
                            .build());
        }

        // In production, call real Telebirr status query API
        // TODO(GATEWAY-DOCS: Obtain Telebirr order status inquiry endpoint, authentication headers, and response schema)
        log.info("Production Telebirr status inquiry invoked for txRef: {} (Gateway docs needed)", txRef);
        return GatewayStatusResult.builder()
                .txRef(txRef)
                .status("PENDING")
                .reachable(false)
                .message("Production Telebirr API status query pending official gateway documentation")
                .build();
    }

    private String findHeader(Map<String, String> headers, String... candidateNames) {
        if (headers == null || headers.isEmpty()) {
            return null;
        }
        for (String candidate : candidateNames) {
            for (Map.Entry<String, String> entry : headers.entrySet()) {
                if (entry.getKey().equalsIgnoreCase(candidate)) {
                    return entry.getValue();
                }
            }
        }
        return null;
    }
}
