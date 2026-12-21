package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SubscriptionSummary {
    private Integer totalSchools;
    private Integer activeSchools;      // ACTIVE status
    private Integer trialSchools;       // TRIAL status
    private Integer inactiveSchools;    // INACTIVE status
    private Integer paidThisMonth;
    private BigDecimal unpaidAmountThisMonth;
    private Integer unpaidThisMonth;
    private Integer overdueCount;
    private BigDecimal totalRevenueThisMonth;
    private BigDecimal totalRevenueAllTime;
    private Integer currentMonth;
    private Integer currentYear;
    private String currentMonthName;
}
