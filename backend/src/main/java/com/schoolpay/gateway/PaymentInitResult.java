package com.schoolpay.gateway;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PaymentInitResult {
    private String checkoutUrl;
    private String txRef;
    private BigDecimal amount;
    private String currency;
    private boolean sandboxMode;
    private Map<String, String> additionalParams;
}
