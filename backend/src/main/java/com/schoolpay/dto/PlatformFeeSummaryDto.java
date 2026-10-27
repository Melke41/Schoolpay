package com.schoolpay.dto;

import com.schoolpay.model.PlatformFeeMode;
import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PlatformFeeSummaryDto {
    private Long schoolId;
    private String schoolName;
    private PlatformFeeMode feeMode;
    private BigDecimal totalFee;
    private Long transactionCount;
}
