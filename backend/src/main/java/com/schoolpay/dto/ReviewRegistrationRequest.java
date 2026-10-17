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
    private BigDecimal subscriptionAmount; // default 1500

    private Integer trialDays; // default 30
}
