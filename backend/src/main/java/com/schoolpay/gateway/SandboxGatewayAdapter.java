package com.schoolpay.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.schoolpay.config.PaymentConfig;
import com.schoolpay.repository.PaymentRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Map;

@Component
@RequiredArgsConstructor
@Slf4j
public class SandboxGatewayAdapter implements PaymentGatewayAdapter {

    private final ObjectMapper objectMapper;
    private final PaymentRepository paymentRepository;

    @Autowired(required = false)
    private PaymentConfig paymentConfig;

    @Override
    public String getGatewayName() {
        return "SANDBOX";
    }

    @Override
    public boolean supports(String paymentMethod) {
        return paymentMethod != null && "SANDBOX".equalsIgnoreCase(paymentMethod.trim());
    }

    @Override
    public PaymentInitResult initiate(PaymentInitiationRequest request) {
        if (paymentConfig != null && !paymentConfig.isSandboxEnabled()) {
            throw new IllegalStateException("Sandbox payment gateway is disabled.");
        }
        String baseReturn = (paymentConfig != null && paymentConfig.getChapaReturnUrl() != null && !paymentConfig.getChapaReturnUrl().isBlank())
                ? paymentConfig.getChapaReturnUrl().replace("/result", "/sandbox")
                : "/parent/payment/sandbox";
        return PaymentInitResult.builder()
                .checkoutUrl(baseReturn + "?txRef=" + request.getTxRef() + "&amount=" + request.getAmount())
                .txRef(request.getTxRef())
                .amount(request.getAmount())
                .currency("ETB")
                .sandboxMode(true)
                .build();
    }

    @Override
    public boolean verifyWebhookSignature(String payload, Map<String, String> headers) {
        return true;
    }

    @Override
    public GatewayWebhookResult parseWebhook(String payload, Map<String, String> headers) {
        try {
            JsonNode root = objectMapper.readTree(payload);
            String txRef = root.hasNonNull("txRef") ? root.get("txRef").asText() : null;
            String status = root.hasNonNull("status") ? root.get("status").asText() : "SUCCESS";
            BigDecimal amount = root.hasNonNull("amount") ? new BigDecimal(root.get("amount").asText()) : null;
            String eventId = root.hasNonNull("eventId") ? root.get("eventId").asText() : "SANDBOX-" + System.currentTimeMillis();

            return GatewayWebhookResult.builder()
                    .txRef(txRef)
                    .status(status)
                    .amount(amount)
                    .eventId(eventId)
                    .rawPayload(payload)
                    .signatureValid(true)
                    .gatewayName(getGatewayName())
                    .build();
        } catch (Exception e) {
            return GatewayWebhookResult.builder()
                    .gatewayName(getGatewayName())
                    .status("FAILED")
                    .rawPayload(payload)
                    .signatureValid(true)
                    .build();
        }
    }

    @Override
    public GatewayStatusResult queryStatus(String txRef) {
        return paymentRepository.findByTxRef(txRef)
                .map(p -> GatewayStatusResult.builder()
                        .txRef(txRef)
                        .status(p.getStatus())
                        .amount(p.getGrossAmount() != null ? p.getGrossAmount() : p.getAmount())
                        .paidAt(p.getPaidAt())
                        .gatewayReference("SANDBOX-REF-" + txRef)
                        .reachable(true)
                        .message("Sandbox query successful")
                        .build())
                .orElseGet(() -> GatewayStatusResult.builder()
                        .txRef(txRef)
                        .status("UNKNOWN")
                        .reachable(true)
                        .message("Not found in sandbox repository")
                        .build());
    }
}
