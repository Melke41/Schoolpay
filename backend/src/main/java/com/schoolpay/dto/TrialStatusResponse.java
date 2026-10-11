package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TrialStatusResponse {
    private Long schoolId;
    private String schoolName;
    private LocalDate trialEndDate;
    private Long daysRemaining;
    private Boolean isExpired;
    private String message;
}
