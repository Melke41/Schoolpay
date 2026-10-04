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
public class FeeTypeSummary {
    private String feeTypeName;
    private String feeTypeType;   // TUITION or BUS
    private BigDecimal amount;    // fee amount per student
    private Long paidCount;       // how many students paid this fee
    private BigDecimal totalCollected;
}
