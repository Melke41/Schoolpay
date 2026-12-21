package com.schoolpay.dto;

import com.schoolpay.model.PlatformFeeMode;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SchoolFeeSettingsDto {
    private PlatformFeeMode feeMode;
    private boolean payerChoiceAllowed;
    private Long policyVersion;

    @DecimalMin(value = "0.00", message = "Fee percent must be at least 0.00")
    @DecimalMax(value = "100.00", message = "Fee percent cannot exceed 100.00")
    private BigDecimal feePercent;

    @DecimalMin(value = "0.00", message = "Flat fee must be at least 0.00")
    private BigDecimal feeFlat;

    @DecimalMin(value = "0.00", message = "Min fee must be at least 0.00")
    private BigDecimal minFee;

    @DecimalMin(value = "0.00", message = "Max fee must be at least 0.00")
    private BigDecimal maxFee;

    private LocalDateTime updatedAt;
}
