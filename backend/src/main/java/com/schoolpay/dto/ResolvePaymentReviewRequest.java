package com.schoolpay.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ResolvePaymentReviewRequest {
    @NotBlank(message = "Resolution action is required (ACCEPT_PAYMENT or REJECT_PAYMENT)")
    private String action; // ACCEPT_PAYMENT | REJECT_PAYMENT

    @NotBlank(message = "Resolution note is required")
    private String resolutionNote;
}
