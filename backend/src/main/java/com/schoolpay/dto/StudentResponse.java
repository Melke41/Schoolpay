package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StudentResponse {
    private Long id;
    private Long schoolId;
    private String schoolName;
    private String fullName;
    private String grade;
    private String parentName;
    private String parentPhone;
    private Boolean hasBus;
    private Boolean isActive;
    private LocalDateTime createdAt;
}
