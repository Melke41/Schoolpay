package com.schoolpay.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.*;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReviewRegistrationRequest {

    @NotBlank(message = "Action is required")
    private String action; // APPROVE or REJECT

    private String rejectionReason; // required if REJECT

    // Only used when approving
    @jakarta.validation.constraints.DecimalMin("1.00")
    @jakarta.validation.constraints.Digits(integer = 12, fraction = 2)
    private BigDecimal subscriptionAmount; // negotiated rate only

    @jakarta.validation.constraints.Min(1)
    @jakarta.validation.constraints.Max(365)
    private Integer trialDays; // default 30
}
