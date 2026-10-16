package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AppMetrics {
    private Long totalPaymentsProcessed;
    private Long totalLoginSuccesses;
    private Long totalLoginFailures;
    private Long totalSmsSent;
    private LocalDateTime timestamp;
    // Note: these reset on server restart
    // For persistent metrics, use a time-series DB
}
