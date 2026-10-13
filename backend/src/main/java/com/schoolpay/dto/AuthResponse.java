package com.schoolpay.dto;

public class AuthResponse {
    private String token;
    private String refreshToken;
    private String role;
    private Long schoolId;
    private String name;
    private String phone;

    public AuthResponse() {
    }

    public AuthResponse(String token, String role, Long schoolId, String name, String phone) {
        this.token = token;
        this.role = role;
        this.schoolId = schoolId;
        this.name = name;
        this.phone = phone;
    }

    public AuthResponse(String token, String refreshToken, String role, Long schoolId, String name, String phone) {
        this.token = token;
        this.refreshToken = refreshToken;
        this.role = role;
        this.schoolId = schoolId;
        this.name = name;
        this.phone = phone;
    }

    public String getToken() {
        return token;
    }

    public void setToken(String token) {
        this.token = token;
    }

    public String getRefreshToken() {
        return refreshToken;
    }

    public void setRefreshToken(String refreshToken) {
        this.refreshToken = refreshToken;
    }

    public String getRole() {
        return role;
    }

    public void setRole(String role) {
        this.role = role;
    }

    public Long getSchoolId() {
        return schoolId;
    }

    public void setSchoolId(Long schoolId) {
        this.schoolId = schoolId;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }
}
