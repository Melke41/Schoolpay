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
public class SubscriptionPaymentInitResponse {
    private String txRef;
    private String checkoutUrl;
    private BigDecimal amount;
    private String currency;      // "ETB"
    private String period;        // "October 2026"
    private String schoolName;
    private String paymentMethod;
    private String status;        // "PENDING"
    private boolean sandboxMode;
    private Long subscriptionId;
}
