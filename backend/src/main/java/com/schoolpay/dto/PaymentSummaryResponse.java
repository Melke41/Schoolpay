package com.schoolpay.dto;

import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PaymentSummaryResponse {
    private Integer month;
    private Integer year;
    private Long totalPaidCount;
    private BigDecimal totalAmountCollected;
    private Long schoolId;
}
