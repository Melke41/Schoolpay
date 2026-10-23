package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SchoolResponse {

    private Long id;
    private String name;
    private String logoUrl;
    private String address;
    private String phone;
    private String city;
    private String region;
    private String subscriptionStatus;
    private LocalDate subscriptionEndDate;
    private String settlementMethod;
    private String merchantAccountRef;
    private LocalDateTime createdAt;
}