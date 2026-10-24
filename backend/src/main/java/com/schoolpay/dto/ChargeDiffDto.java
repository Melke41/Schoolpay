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
public class ChargeDiffDto {
    private Long chargeId;
    private Long studentId;
    private String studentName;
    private String feeTypeName;
    private BigDecimal currentDiscount;
    private BigDecimal currentDue;
    private BigDecimal newDiscount;
    private BigDecimal newDue;
    private BigDecimal delta; // currentDue - newDue (positive means discount savings)
    private String currentStatus;
    private String newStatus;
}
