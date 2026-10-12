package com.schoolpay.dto;

import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OutstandingStudentSummary {
    private Long studentId;
    private String studentName;
    private String grade;
    private BigDecimal totalOutstanding;
    private Integer unpaidFeesCount;
}
