package com.schoolpay.dto;

import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PaymentResponse {
    private Long id;
    private Long studentId;
    private String studentName;
    private String studentGrade;
    private Long feeTypeId;
    private String feeTypeName;
    private Long schoolId;
    private String schoolName;
    private String parentName;
    private BigDecimal amount;
    private BigDecimal grossAmount;
    private BigDecimal earlyDiscountAmount;
    private BigDecimal platformFeeAmount;
    private String feeModeSnapshot;
    private String status;        // PENDING, PAID, FAILED
    private String paymentMethod; // TELEBIRR, CBE, CASH
    private String txRef;         // null for cash payments
    private LocalDateTime paidAt;
    private Integer month;
    private Integer year;
    private String recordedByName; // admin who recorded cash payment
    private LocalDateTime createdAt;
}
