package com.schoolpay.dto;

import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CashPaymentPreviewResponse {
    private Long studentId;
    private String studentName;
    private Long feeTypeId;
    private String feeTypeName;
    private Integer month;
    private Integer year;
    private BigDecimal baseAmount;
    private BigDecimal discountAmount;
    private BigDecimal lateFeeAmount;
    private BigDecimal amountDue;
    private BigDecimal amountPaid;
    private BigDecimal balance;
    private LocalDate dueDate;
    private BigDecimal principalAmount;
    private BigDecimal earlyDiscountAmount;
    private BigDecimal platformFeeAmount;
    private BigDecimal grossAmount;
    private boolean earlyDiscountApplied;
}
