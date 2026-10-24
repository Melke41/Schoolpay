package com.schoolpay.dto;

import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReceiptData {
    // School info
    private String schoolName;
    private String schoolAddress;
    private String schoolPhone;

    // Student info
    private String studentName;
    private String studentGrade;
    private String parentName;
    private String parentPhone;

    // Payment info
    private Long paymentId;
    private String receiptNumber;  // formatted: SP-2025-000001
    private BigDecimal amount;
    private BigDecimal totalDue;
    private BigDecimal paidToDate;
    private BigDecimal remainingBalance;
    private String feeTypeName;
    private String feeTypeType;    // TUITION or BUS
    private String paymentMethod;  // CASH, TELEBIRR, CBE
    private String monthName;      // e.g. "October"
    private Integer year;
    private LocalDateTime paidAt;
    private String recordedByName;
    private String academicYear;

    // School branding
    private String logoUrl;
    private String tagline;
    private String primaryColor;
}
