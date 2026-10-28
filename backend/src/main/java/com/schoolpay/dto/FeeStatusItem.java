package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class FeeStatusItem {
    private Long feeTypeId;
    private String feeTypeName;
    private String feeTypeCategory; // TUITION or BUS
    private BigDecimal amount;
    private String status;          // PAID or UNPAID
    private LocalDateTime paidAt;   // null if UNPAID
    private Long paymentId;         // null if UNPAID, use for receipt download
    private String academicYear;

    private BigDecimal baseAmount;
    private BigDecimal discountAmount;
    private BigDecimal lateFeeAmount;
    private BigDecimal amountDue;
    private BigDecimal amountPaid;
    private BigDecimal balance;
    private java.time.LocalDate dueDate;
    private BigDecimal earlyDiscountAmount;
}
