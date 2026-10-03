package com.schoolpay.dto;

import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.AllArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Getter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FeeTypeResponse {
    private Long id;
    private Long schoolId;
    private String name;
    private BigDecimal amount;
    private String type;
    private String academicYear;
    private Boolean isActive;
    private LocalDateTime createdAt;
}
