package com.schoolpay.dto;

import com.schoolpay.model.CalendarType;
import lombok.*;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SchoolBrandingRequest {
    private String name;
    private String address;
    private String phone;
    private String tagline; // Optional school motto
    private String primaryColor; // Hex color e.g. #1A56DB
    private CalendarType calendarType;
}
