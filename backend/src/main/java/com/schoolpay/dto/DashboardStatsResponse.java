package com.schoolpay.dto;

import lombok.*;

import java.math.BigDecimal;
import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DashboardStatsResponse {
    private Long totalStudents;
    private Long activeStudents;
    private BigDecimal collectedThisMonth;
    private Long unpaidThisMonth;
    private BigDecimal tuitionCollected;
    private BigDecimal busCollected;
    private List<MonthTrendDto> last6MonthsTrend;
    private List<RecentPaymentDto> recentPayments;
}
