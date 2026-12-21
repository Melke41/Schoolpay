package com.schoolpay.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class InitiatePaymentRequest {

    @NotNull(message = "Student ID is required")
    private Long studentId;

    @NotNull(message = "Fee type ID is required")
    private Long feeTypeId;

    @NotNull(message = "Month is required")
    @Min(value = 1, message = "Month must be between 1 and 12")
    @Max(value = 12, message = "Month must be between 1 and 12")
    private Integer month;

    @NotNull(message = "Year is required")
    private Integer year;

    private BigDecimal amount;

    @NotNull(message = "Review the payment quote first")
    private BigDecimal expectedPrincipalAmount;

    @NotNull(message = "Review the payment quote first")
    private BigDecimal expectedGrossAmount;

    private String paymentMethod; // "CHAPA", "TELEBIRR", or "CBE"
}
