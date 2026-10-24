package com.schoolpay.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ManualAdjustmentRequest {

    @NotNull(message = "Adjustment amount is required")
    @DecimalMin(value = "0.01", message = "Adjustment amount must be positive")
    private BigDecimal amount;

    private String reasonCode;

    @Size(max = 200, message = "Note cannot exceed 200 characters")
    private String note;
}
