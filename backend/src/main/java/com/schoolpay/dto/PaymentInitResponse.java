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
public class PaymentInitResponse {
    private String checkoutUrl;     // redirect parent here
    private String txRef;           // transaction reference
    private BigDecimal amount;
    private BigDecimal grossAmount;
    private BigDecimal earlyDiscountAmount;
    private BigDecimal platformFeeAmount;
    private String currency;        // "ETB"
    private String studentName;
    private String feeTypeName;
    private String status;          // "PENDING"
    private String paymentMethod;   // "CHAPA", "TELEBIRR", or "CBE"
    private boolean sandboxMode;    // true if mock
    private Long paymentId;         // our internal payment ID
}
