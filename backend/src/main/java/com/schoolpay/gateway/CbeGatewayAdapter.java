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
public class CbeGatewayAdapter implements PaymentGatewayAdapter {

    private final PaymentConfig paymentConfig;
    private final ObjectMapper objectMapper;
    private final PaymentRepository paymentRepository;

    @Override
    public String getGatewayName() {
        return "CBE";
    }

    @Override
    public boolean supports(String paymentMethod) {
        if (paymentMethod == null) return false;
        String normalized = paymentMethod.trim().toUpperCase();
        return "CBE".equals(normalized) || "CBE_BIRR".equals(normalized);
    }

    @Override
    public PaymentInitResult initiate(PaymentInitiationRequest request) {
        if (!paymentConfig.isCbeEnabled()) {
            throw new IllegalStateException("CBE Birr direct checkout is currently disabled. Please pay using Chapa.");
        }
        boolean sandbox = paymentConfig.isCbeSandboxMode();
        String checkoutUrl;

        if (sandbox) {
            checkoutUrl = String.format("http://localhost:5173/parent/payment/sandbox?txRef=%s&amount=%s&method=CBE",
                    request.getTxRef(), request.getAmount());
        } else {
            // TODO(GATEWAY-DOCS: Obtain official CBE Birr checkout initiation endpoint, payload encryption format, and credentials)
            checkoutUrl = paymentConfig.getCbeReturnUrl() + "?txRef=" + request.getTxRef();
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
        // In sandbox mode, signature check may be bypassed ONLY when CBE_SANDBOX is true
        if (paymentConfig.isCbeSandboxMode()) {
            return true;
        }

        // In production, signature verification is strictly enforced
        // TODO(GATEWAY-DOCS: Confirm CBE Birr signature header name, signing key algorithm, and format)
        String signatureHeader = findHeader(headers, "X-Cbe-Signature", "Signature", "X-Signature");
        if (signatureHeader == null || signatureHeader.isBlank()) {
            log.warn("CBE Birr webhook rejected: Missing signature header in production mode");
            return false;
        }

        try {
            String secretKey = paymentConfig.getCbeAppKey();
            if (secretKey == null || secretKey.isBlank()) {
                log.error("CBE app key is not configured for signature verification");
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
            log.error("Error computing CBE webhook signature: {}", e.getMessage());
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
            log.error("Failed to parse CBE webhook JSON: {}", e.getMessage());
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
        if (paymentConfig.isCbeSandboxMode()) {
            if (txRef != null && txRef.contains("PAID-ON-GATEWAY")) {
                return GatewayStatusResult.builder()
                        .txRef(txRef)
                        .status("PAID")
                        .reachable(true)
                        .message("Simulated PAID on CBE gateway")
                        .build();
            }
            if (txRef != null && txRef.contains("FAILED-ON-GATEWAY")) {
                return GatewayStatusResult.builder()
                        .txRef(txRef)
                        .status("FAILED")
                        .reachable(true)
                        .message("Simulated FAILED on CBE gateway")
                        .build();
            }

            return paymentRepository.findByTxRef(txRef)
                    .map(p -> GatewayStatusResult.builder()
                            .txRef(txRef)
                            .status(p.getStatus())
                            .amount(p.getAmount())
                            .paidAt(p.getPaidAt())
                            .gatewayReference("MOCK-CBE-" + txRef)
                            .reachable(true)
                            .message("CBE Sandbox query status")
                            .build())
                    .orElseGet(() -> GatewayStatusResult.builder()
                            .txRef(txRef)
                            .status("UNKNOWN")
                            .reachable(true)
                            .message("TxRef not found locally in CBE sandbox")
                            .build());
        }

        // In production, call real CBE status query API
        // TODO(GATEWAY-DOCS: Obtain CBE Birr status inquiry API endpoint, headers, and request body format)
        log.info("Production CBE status inquiry invoked for txRef: {} (Gateway docs needed)", txRef);
        return GatewayStatusResult.builder()
                .txRef(txRef)
                .status("PENDING")
                .reachable(false)
                .message("Production CBE Birr API status query pending official gateway documentation")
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
