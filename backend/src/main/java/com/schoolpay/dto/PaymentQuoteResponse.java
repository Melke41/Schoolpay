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
public class PaymentQuoteResponse {
    private BigDecimal principalAmount;
    private BigDecimal earlyDiscountAmount;
    private BigDecimal platformFeeAmount;
    private BigDecimal grossAmount;
    private String feeMode;
    private BigDecimal feePercent;
    private BigDecimal feeFlat;
    private String currency;
    private String paymentMethod;
}
