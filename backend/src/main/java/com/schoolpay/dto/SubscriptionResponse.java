package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SubscriptionResponse {
    private Long id;
    private Long schoolId;
    private String schoolName;
    private BigDecimal amount;
    private Long activeStudents;
    private BigDecimal monthlyRate;
    private LocalDate serviceFrom;
    private String status; // PAID, UNPAID, OVERDUE
    private Integer billingMonth;
    private Integer billingYear;
    private String billingPeriod; // "October 2026"
    private LocalDateTime paidAt;
    private LocalDate dueDate;
    private String notes;
    private LocalDateTime createdAt;
}
