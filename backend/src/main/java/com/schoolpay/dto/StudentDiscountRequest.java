package com.schoolpay.dto;

import com.schoolpay.model.DiscountReason;
import com.schoolpay.model.DiscountType;
import jakarta.validation.constraints.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StudentDiscountRequest {

    private Long feeTypeId; // nullable: applies to all TUITION fees

    @NotNull(message = "Discount type is required")
    private DiscountType discountType;

    @NotNull(message = "Value is required")
    @DecimalMin(value = "0.01", message = "Value must be greater than zero")
    private BigDecimal value;

    @NotNull(message = "Reason code is required")
    private DiscountReason reasonCode;

    @Size(max = 200, message = "Note cannot exceed 200 characters")
    private String note;

    @NotNull(message = "Start month is required")
    @Min(value = 1, message = "Start month must be between 1 and 12")
    @Max(value = 12, message = "Start month must be between 1 and 12")
    private Integer startMonth;

    @NotNull(message = "Start year is required")
    @Min(value = 2020, message = "Start year must be >= 2020")
    private Integer startYear;

    @Min(value = 1, message = "End month must be between 1 and 12")
    @Max(value = 12, message = "End month must be between 1 and 12")
    private Integer endMonth;

    @Min(value = 2020, message = "End year must be >= 2020")
    private Integer endYear;
}
