package com.schoolpay.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PaymentSettingsDto {
    private Boolean allowPartialPayments;

    @DecimalMin(value = "0.00", message = "Minimum partial amount must be non-negative")
    private BigDecimal minPartialAmount;

    private Boolean siblingDiscountEnabled;

    @DecimalMin(value = "0.00", message = "Sibling 2nd child percent must be between 0 and 100")
    @DecimalMax(value = "100.00", message = "Sibling 2nd child percent must be between 0 and 100")
    private BigDecimal sibling2ndPercent;

    @DecimalMin(value = "0.00", message = "Sibling 3rd+ child percent must be between 0 and 100")
    @DecimalMax(value = "100.00", message = "Sibling 3rd+ child percent must be between 0 and 100")
    private BigDecimal sibling3rdPlusPercent;

    @DecimalMin(value = "0.00", message = "Sibling 4th+ child percent must be between 0 and 100")
    @DecimalMax(value = "100.00", message = "Sibling 4th+ child percent must be between 0 and 100")
    private BigDecimal sibling4thPlusPercent;

    private String siblingFeeCategories;

    private String siblingOrdering;

    @DecimalMin(value = "0.00", message = "Staff child default percent must be between 0 and 100")
    @DecimalMax(value = "100.00", message = "Staff child default percent must be between 0 and 100")
    private BigDecimal staffChildDefaultPercent;

    private Boolean allowDiscountStacking;
}
