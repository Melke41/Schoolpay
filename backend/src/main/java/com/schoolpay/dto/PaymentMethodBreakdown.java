package com.schoolpay.dto;

import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PaymentMethodBreakdown {
    private String method; // CASH, TELEBIRR, CBE
    private Long count;
    private BigDecimal totalAmount;
    private Double percentage;
}
