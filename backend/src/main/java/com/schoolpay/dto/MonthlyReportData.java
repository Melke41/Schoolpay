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
public class MonthlyReportData {
    private String schoolName;
    private String monthName;       // e.g. "October"
    private Integer month;
    private Integer year;
    private String generatedAt;     // formatted datetime
    private String generatedBy;     // admin name

    // Sheet 1 — All payments
    private List<PaymentResponse> payments;

    // Sheet 2 — Summary by fee type
    private List<FeeTypeSummary> feeTypeSummaries;
    private BigDecimal grandTotal;
    private Long totalPaymentsCount;

    // Sheet 3 — Outstanding (unpaid students)
    private List<OutstandingStudent> outstandingStudents;
    private Long outstandingCount;
}
