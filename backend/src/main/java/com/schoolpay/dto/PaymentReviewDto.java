package com.schoolpay.dto;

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
public class PaymentReviewDto {
    private Long id;
    private Long paymentId;
    private String txRef;
    private String studentName;
    private String schoolName;
    private BigDecimal amount;
    private String reason;
    private String details;
    private String status;
    private String resolvedBy;
    private LocalDateTime resolvedAt;
    private String resolutionNote;
    private LocalDateTime createdAt;
}
