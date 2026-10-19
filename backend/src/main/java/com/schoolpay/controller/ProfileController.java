package com.schoolpay.controller;

import com.schoolpay.dto.AdminProfileResponse;
import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.ChangePasswordRequest;
import com.schoolpay.dto.UpdateProfileRequest;
import com.schoolpay.dto.NotificationPreferenceRequest;
import com.schoolpay.dto.NotificationPreferenceResponse;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.Parent;
import com.schoolpay.repository.ParentRepository;
import com.schoolpay.service.AdminService;
import com.schoolpay.service.NotificationPreferenceService;
import com.schoolpay.util.SecurityUtil;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/profile")
public class ProfileController {

    private final AdminService adminService;
    private final SecurityUtil securityUtil;
    private final NotificationPreferenceService preferenceService;
    private final ParentRepository parentRepository;

    public ProfileController(AdminService adminService,
                             SecurityUtil securityUtil,
                             NotificationPreferenceService preferenceService,
                             ParentRepository parentRepository) {
        this.adminService = adminService;
        this.securityUtil = securityUtil;
        this.preferenceService = preferenceService;
        this.parentRepository = parentRepository;
    }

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

    @GetMapping("/notification-preferences")
    public ResponseEntity<ApiResponse<NotificationPreferenceResponse>> getPreferences() {
        String role = securityUtil.getCurrentRole();
        if ("PARENT".equals(role) || "ROLE_PARENT".equals(role)) {
            Long parentId = securityUtil.getCurrentParentId();
            return ResponseEntity.ok(ApiResponse.success(
                    preferenceService.getParentPreferences(parentId),
                    "Preferences retrieved"));
        } else {
            Long adminId = securityUtil.getCurrentAdminId();
            return ResponseEntity.ok(ApiResponse.success(
                    preferenceService.getAdminPreferences(adminId),
                    "Preferences retrieved"));
        }
    }

    @PutMapping("/notification-preferences")
    public ResponseEntity<ApiResponse<NotificationPreferenceResponse>> updatePreferences(
            @RequestBody NotificationPreferenceRequest request) {
        String role = securityUtil.getCurrentRole();
        if ("PARENT".equals(role) || "ROLE_PARENT".equals(role)) {
            Long parentId = securityUtil.getCurrentParentId();
            return ResponseEntity.ok(ApiResponse.success(
                    preferenceService.updateParentPreferences(parentId, request),
                    "Preferences updated successfully"));
        } else {
            Long adminId = securityUtil.getCurrentAdminId();
            return ResponseEntity.ok(ApiResponse.success(
                    preferenceService.updateAdminPreferences(adminId, request),
                    "Preferences updated successfully"));
        }
    }

    @PutMapping("/language")
    public ResponseEntity<ApiResponse<String>> updateLanguage(
            @RequestBody Map<String, String> body) {
        String language = body != null ? body.get("language") : null;
        if (!"en".equals(language) && !"am".equals(language)) {
            throw new IllegalArgumentException("Supported languages: en, am");
        }

        Long parentId = securityUtil.getCurrentParentId();
        if (parentId != null) {
            Parent parent = parentRepository.findById(parentId)
                    .orElseThrow(() -> new ResourceNotFoundException("Parent not found"));
            parent.setPreferredLanguage(language);
            parentRepository.save(parent);
        }

        return ResponseEntity.ok(ApiResponse.success(language, "Language updated"));
    }
}
