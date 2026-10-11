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
public class MonthlyRevenueItem {
    private Integer month;
    private Integer year;
    private String monthName;
    private BigDecimal totalRevenue;
    private Integer paidSchools;
    private Integer unpaidSchools;
    private Integer overdueSchools;
}
