package com.schoolpay.dto;

import lombok.*;

import java.math.BigDecimal;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SystemAnalyticsResponse {
    private Integer year;
    
    // System-wide KPIs
    private Long totalSchools;
    private Long totalStudents;
    private Long totalPaymentsThisYear;
    private BigDecimal totalVolumeThisYear; // all payments
    private BigDecimal totalRevenueThisYear; // subscriptions
    private BigDecimal totalPlatformFeeRevenue; // accrued platform fees
    
    // Growth
    private List<MonthlyCollectionData> systemMonthlyTrend;
    
    // Top performing schools
    private List<SchoolPerformanceData> topSchools;
    
    // Geographic breakdown (by city if available)
    private Long activeSchoolsCount;
    private Long trialSchoolsCount;
}
