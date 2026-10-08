package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LinkedStudentInfo {
    private Long studentId;
    private String studentName;
    private String grade;
    private Long schoolId;
    private String schoolName;
    private Boolean hasBus;
    private Boolean isActive;
}
