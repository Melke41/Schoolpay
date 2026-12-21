package com.schoolpay.dto;

import com.schoolpay.model.PlatformFeeMode;
import jakarta.validation.constraints.NotNull;

/** Schools can select the payer, never the contractual rate. */
public record FeePayerRequest(@NotNull PlatformFeeMode feeMode, @NotNull Long policyVersion) {}
