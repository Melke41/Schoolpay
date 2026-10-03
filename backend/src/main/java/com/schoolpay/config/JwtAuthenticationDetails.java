package com.schoolpay.config;

import lombok.Getter;

@Getter
public class JwtAuthenticationDetails {
    private final String phone;
    private final Long schoolId;
    private final String role;
    private final Long adminId;

    public JwtAuthenticationDetails(String phone, Long schoolId, String role, Long adminId) {
        this.phone = phone;
        this.schoolId = schoolId;
        this.role = role;
        this.adminId = adminId;
    }

    public JwtAuthenticationDetails(String phone, Long schoolId, String role) {
        this(phone, schoolId, role, null);
    }
}
