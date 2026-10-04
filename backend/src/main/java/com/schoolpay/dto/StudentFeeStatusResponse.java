package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StudentFeeStatusResponse {
    // Student info
    private Long studentId;
    private String studentName;
    private String grade;
    private String parentName;
    private String parentPhone;
    private Boolean hasBus;
    private Boolean isActive;

    // Current month fee status
    private Integer currentMonth;
    private Integer currentYear;
    private String currentMonthName;
    private List<FeeStatusItem> currentMonthFees;
    private BigDecimal totalOwedThisMonth;
    private BigDecimal totalPaidThisMonth;
    private Boolean fullyPaidThisMonth;

    // Full payment history
    private List<PaymentResponse> paymentHistory;
    private BigDecimal totalPaidAllTime;
    private Integer totalPaymentsCount;
}
