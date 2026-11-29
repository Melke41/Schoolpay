package com.schoolpay.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SchoolRegistrationRequest {

    @NotBlank(message = "School name is required")
    private String schoolName;

    private String schoolAddress;

    @NotBlank(message = "School phone is required")
    private String schoolPhone;

    private String schoolType; // PRIVATE, NGO, GOVERNMENT

    private Integer estimatedStudentCount;

    @NotBlank(message = "City is required")
    private String city;

    private String region;

    @NotBlank(message = "Contact name is required")
    private String contactName;

    @NotBlank(message = "Contact phone is required")
    private String contactPhone;

    @NotBlank(message = "Contact email is required")
    @Email(message = "Invalid email format")
    private String contactEmail;

    private String contactRole;
}
