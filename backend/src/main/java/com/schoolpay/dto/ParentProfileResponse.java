package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ParentProfileResponse {
    private Long id;
    private String name;
    private String phone;
    private String preferredLanguage;
    private String role;
    private Boolean isActive;
    private LocalDateTime createdAt;
    private List<LinkedStudentInfo> students;
    private BigDecimal totalPaidAllTime;
    private Integer totalPaymentsCount;
}
