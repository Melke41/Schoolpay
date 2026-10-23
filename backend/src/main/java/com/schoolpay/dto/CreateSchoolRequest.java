package com.schoolpay.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CreateSchoolRequest {

    @NotBlank(message = "School name is required")
    private String name;

    private String address;
    private String phone;
    private String city;
    private String region;
    private String logoUrl;
    private String settlementMethod;
    private String merchantAccountRef;
}