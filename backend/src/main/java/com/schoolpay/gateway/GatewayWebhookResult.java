package com.schoolpay.gateway;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class GatewayWebhookResult {
    private String txRef;
    private String status; // SUCCESS, FAILED, PENDING
    private BigDecimal amount;
    private String eventId;
    private String outTradeNo;
    private String rawPayload;
    private boolean signatureValid;
    private String gatewayName;
}
