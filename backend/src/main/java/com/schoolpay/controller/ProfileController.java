package com.schoolpay.controller;

import com.schoolpay.dto.AdminProfileResponse;
import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.ChangePasswordRequest;
import com.schoolpay.dto.UpdateProfileRequest;
import com.schoolpay.service.AdminService;
import com.schoolpay.util.SecurityUtil;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/profile")
@RequiredArgsConstructor
public class ProfileController {

    private final AdminService adminService;
    private final SecurityUtil securityUtil;

    @GetMapping
    public ResponseEntity<ApiResponse<AdminProfileResponse>> getProfile() {
        Long adminId = securityUtil.getCurrentAdminId();
        AdminProfileResponse profile = adminService.getAdminProfile(adminId);
        return ResponseEntity.ok(ApiResponse.success(profile, "Profile retrieved successfully"));
    }

    @PutMapping("/name")
    public ResponseEntity<ApiResponse<AdminProfileResponse>> updateName(
            @Valid @RequestBody UpdateProfileRequest request) {
        Long adminId = securityUtil.getCurrentAdminId();
        AdminProfileResponse profile = adminService.updateAdminName(adminId, request);
        return ResponseEntity.ok(ApiResponse.success(profile, "Profile updated successfully"));
    }

    @PutMapping("/password")
    public ResponseEntity<ApiResponse<Void>> changePassword(
            @Valid @RequestBody ChangePasswordRequest request) {
        Long adminId = securityUtil.getCurrentAdminId();
        adminService.changePassword(adminId, request);
        return ResponseEntity.ok(ApiResponse.success(null, "Password changed successfully"));
    }
}
