package com.schoolpay.dto;

import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SiblingExclusionRequest {

    @NotNull(message = "excludeFromSiblingDiscount flag is required")
    private Boolean excludeFromSiblingDiscount;
}
