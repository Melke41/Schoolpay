package com.schoolpay.dto;

import com.schoolpay.model.CalendarType;
import lombok.*;

import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SchoolBrandingResponse {
    private Long schoolId;
    private String name;
    private String address;
    private String phone;
    private String logoUrl;
    private String tagline;
    private String primaryColor;
    private CalendarType calendarType;
    private String subscriptionStatus;
    private LocalDate subscriptionEndDate;
}
