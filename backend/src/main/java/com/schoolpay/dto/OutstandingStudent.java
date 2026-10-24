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
public class OutstandingStudent {
    private String studentName;
    private String grade;
    private String parentName;
    private String parentPhone;
    private List<String> unpaidFeeTypes; // fee type names not yet paid
    private BigDecimal totalDue;         // Total amount due for period
    private BigDecimal totalPaid;        // Total amount paid to date
    private BigDecimal totalOutstanding; // Remaining balance (Due - Paid)
}
