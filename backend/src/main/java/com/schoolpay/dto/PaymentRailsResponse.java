package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PaymentRailsResponse {
    private boolean chapaEnabled;
    private boolean telebirrEnabled;
    private boolean cbeEnabled;
    private boolean chapaSandboxMode;
    private BigDecimal chapaDefaultFeePercent;
    private BigDecimal chapaDefaultFeeFlat;
}
