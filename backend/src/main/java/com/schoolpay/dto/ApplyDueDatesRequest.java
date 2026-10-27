package com.schoolpay.dto;

import jakarta.validation.constraints.NotNull;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ApplyDueDatesRequest {
    @NotNull(message = "Expected count is required")
    private Integer expectedCount;
}
