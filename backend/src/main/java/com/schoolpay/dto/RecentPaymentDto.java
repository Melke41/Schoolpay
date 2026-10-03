package com.schoolpay.dto;

import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RecentPaymentDto {
    private Long id;
    private String studentName;
    private String feeTypeName;
    private BigDecimal amount;
    private String paymentMethod;
    private LocalDateTime paidAt;
}
