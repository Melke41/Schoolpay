package com.schoolpay.dto;

import lombok.*;

import java.math.BigDecimal;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SchoolAnalyticsResponse {
    private Long schoolId;
    private String schoolName;
    private Integer year;
    private String currentMonthName;
    
    // KPIs
    private Long totalActiveStudents;
    private Long totalStudentsPaidThisMonth;
    private Double collectionRateThisMonth; // percentage
    private BigDecimal totalCollectedThisMonth;
    private BigDecimal totalCollectedThisYear;
    private Long totalPaymentsThisYear;
    
    // Trend data
    private List<MonthlyCollectionData> monthlyTrend;
    
    // Breakdowns
    private List<FeeTypeBreakdown> feeTypeBreakdown;
    private List<PaymentMethodBreakdown> methodBreakdown;
    
    // Outstanding
    private List<OutstandingStudentSummary> topUnpaidStudents;
    
    // Peak days
    private List<PeakDayData> peakPaymentDays;
}
