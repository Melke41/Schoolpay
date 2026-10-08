package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WebhookPayload {
    private String txRef;
    private String status;      // "SUCCESS" or "FAILED"
    private String outTradeNo;  // Telebirr transaction ID
    private BigDecimal amount;
    private String msisdn;      // parent phone number
    private String timestamp;
    private String signature;   // for real Telebirr verification
}
