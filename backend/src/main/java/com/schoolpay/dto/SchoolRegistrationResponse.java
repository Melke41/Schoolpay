package com.schoolpay.dto;

import lombok.*;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SchoolRegistrationResponse {

    private Long id;
    private String schoolName;
    private String schoolAddress;
    private String schoolPhone;
    private String schoolType;
    private Integer estimatedStudentCount;
    private String city;
    private String region;
    private String contactName;
    private String contactPhone;
    private String contactEmail;
    private String contactRole;
    private String status;
    private String rejectionReason;
    private LocalDateTime approvedAt;
    private Long createdSchoolId;
    private LocalDateTime createdAt;
    private String timeAgo;
    private String tempPassword;
}
