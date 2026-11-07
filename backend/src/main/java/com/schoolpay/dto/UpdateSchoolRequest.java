package com.schoolpay.dto;

import com.schoolpay.model.CalendarType;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UpdateSchoolRequest {

    private String name;
    private String address;
    private String phone;
    private String city;
    private String region;
    private String logoUrl;
    private CalendarType calendarType;
    private String settlementMethod;
    private String merchantAccountRef;
}
