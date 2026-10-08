package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ParentDashboardResponse {
    private Long parentId;
    private String parentName;
    private String phone;
    private Integer currentMonth;
    private Integer currentYear;
    private String currentMonthName;
    private List<StudentSummaryCard> students;
    private BigDecimal totalOutstandingAllStudents;
    private BigDecimal totalPaidThisMonthAllStudents;
}
