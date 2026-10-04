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
public class AdminProfileResponse {
    private Long id;
    private String name;
    private String phone;
    private String role;
    private Boolean isActive;
    private LocalDateTime createdAt;

    // School info (null for SUPER_ADMIN)
    private Long schoolId;
    private String schoolName;
    private String schoolAddress;
    private String schoolPhone;
    private String subscriptionStatus;
}
