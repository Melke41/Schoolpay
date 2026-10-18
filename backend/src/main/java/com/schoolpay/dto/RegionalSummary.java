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
public class RegionalSummary {
    private String region;
    private Long totalSchools;
    private Long activeSchools;
    private Long trialSchools;
    private Long inactiveSchools;
    private Long totalStudents;
    private BigDecimal totalRevenue;
    private List<CityBreakdown> cities;
}
