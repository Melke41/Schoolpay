package com.schoolpay.dto;

import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FeeTypeBreakdown {
    private String feeTypeName;
    private String feeTypeCategory; // TUITION or BUS
    private BigDecimal totalCollected;
    private Long paymentCount;
    private Double percentage; // of total year collection
}
