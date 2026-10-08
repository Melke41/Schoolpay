package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class StudentSummaryCard {
    private Long studentId;
    private String studentName;
    private String grade;
    private String schoolName;
    private Boolean hasBus;
    private Boolean isActive;

    // Current month fee summary
    private BigDecimal totalOwed;
    private BigDecimal totalPaid;
    private BigDecimal totalOutstanding;
    private Boolean fullyPaid;
    private Integer unpaidFeesCount;

    // Status label
    private String statusLabel; // "Fully Paid", "Partially Paid", "Unpaid"
    private String statusColor; // "green", "amber", "red"
}
