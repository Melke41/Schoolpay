package com.schoolpay.gateway;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class GatewayStatusResult {
    private String txRef;
    private String status; // PAID, PENDING, FAILED, UNKNOWN
    private BigDecimal amount;
    private String currency;
    private BigDecimal gatewayFee;
    private LocalDateTime paidAt;
    private String gatewayReference;
    private String message;
    private boolean reachable;
}
