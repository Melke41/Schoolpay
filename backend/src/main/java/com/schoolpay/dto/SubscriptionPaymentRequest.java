package com.schoolpay.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SubscriptionPaymentRequest {
    @NotNull(message = "Subscription ID is required")
    private Long subscriptionId;

    @NotBlank(message = "Payment method is required")
    private String paymentMethod; // "TELEBIRR" or "CBE"
}
