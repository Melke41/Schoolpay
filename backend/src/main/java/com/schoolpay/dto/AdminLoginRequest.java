package com.schoolpay.dto;

import jakarta.validation.constraints.NotBlank;

public class AdminLoginRequest {
    @NotBlank(message = "Phone is required")
    private String phone;

    @lombok.Getter @lombok.Setter
    @jakarta.validation.constraints.Size(max=40)
    private String factorCode;
    @lombok.Getter @lombok.Setter @jakarta.validation.constraints.Size(max=72)
    private String newPassword;
    @lombok.Getter @lombok.Setter @jakarta.validation.constraints.Size(max=40)
    private String recoveryCode;

    @NotBlank(message = "Password is required")
    private String password;

    public AdminLoginRequest() {
    }

    public AdminLoginRequest(String phone, String password) {
        this.phone = phone;
        this.password = password;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }

    public String getPassword() {
        return password;
    }

    public void setPassword(String password) {
        this.password = password;
    }
}
