package com.schoolpay.dto;

import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SchoolPerformanceData {
    private Long schoolId;
    private String schoolName;
    private Long totalStudents;
    private BigDecimal totalCollectedThisYear;
    private Double collectionRate;
    private String subscriptionStatus;
}
