package com.schoolpay.controller;

import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.ReviewRegistrationRequest;
import com.schoolpay.dto.SchoolRegistrationRequest;
import com.schoolpay.dto.SchoolRegistrationResponse;
import com.schoolpay.service.SchoolRegistrationService;
import com.schoolpay.util.SecurityUtil;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
@Slf4j
public class SchoolRegistrationController {

    private final SchoolRegistrationService registrationService;
    private final SecurityUtil securityUtil;
    private final com.schoolpay.util.LogMasker logMasker;

    // POST /api/register/school
    // PUBLIC — no auth required
    @PostMapping("/register/school")
    public ResponseEntity<ApiResponse<SchoolRegistrationResponse>> registerSchool(
            @Valid @RequestBody SchoolRegistrationRequest request) {
        log.info("Received public school registration for: {}", request.getSchoolName());
        SchoolRegistrationResponse response = registrationService.submitRegistration(request);
        return ResponseEntity.ok(ApiResponse.success(response, "Registration submitted successfully"));
    }

    // GET /api/superadmin/registrations
    // SUPER_ADMIN only
    @GetMapping("/superadmin/registrations")
    @PreAuthorize("hasAnyAuthority('SUPER_ADMIN', 'ROLE_SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<List<SchoolRegistrationResponse>>> getAllRegistrations() {
        List<SchoolRegistrationResponse> list = registrationService.getAllRegistrations();
        return ResponseEntity.ok(ApiResponse.success(list, "Registrations retrieved successfully"));
    }

    // GET /api/superadmin/registrations/pending
    // SUPER_ADMIN only
    @GetMapping("/superadmin/registrations/pending")
    @PreAuthorize("hasAnyAuthority('SUPER_ADMIN', 'ROLE_SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<List<SchoolRegistrationResponse>>> getPendingRegistrations() {
        List<SchoolRegistrationResponse> list = registrationService.getPendingRegistrations();
        return ResponseEntity.ok(ApiResponse.success(list, "Pending registrations retrieved successfully"));
    }

    // GET /api/superadmin/registrations/pending-count
    // SUPER_ADMIN only
    @GetMapping("/superadmin/registrations/pending-count")
    @PreAuthorize("hasAnyAuthority('SUPER_ADMIN', 'ROLE_SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<Map<String, Long>>> getPendingCount() {
        long count = registrationService.getPendingCount();
        return ResponseEntity.ok(ApiResponse.success(Map.of("count", count), "Pending count retrieved"));
    }

    // GET /api/superadmin/registrations/{id}
    // SUPER_ADMIN only
    @GetMapping("/superadmin/registrations/{id}")
    @PreAuthorize("hasAnyAuthority('SUPER_ADMIN', 'ROLE_SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<SchoolRegistrationResponse>> getRegistrationById(
            @PathVariable Long id) {
        SchoolRegistrationResponse response = registrationService.getRegistrationById(id);
        return ResponseEntity.ok(ApiResponse.success(response, "Registration details retrieved"));
    }

    // PUT /api/superadmin/registrations/{id}/review
    // SUPER_ADMIN only
    @PutMapping("/superadmin/registrations/{id}/review")
    @PreAuthorize("hasAnyAuthority('SUPER_ADMIN', 'ROLE_SUPER_ADMIN')")
    public ResponseEntity<ApiResponse<SchoolRegistrationResponse>> reviewRegistration(
            @PathVariable Long id,
            @Valid @RequestBody ReviewRegistrationRequest request,
            Principal principal) {
        String reviewerPhone = principal != null ? principal.getName() : securityUtil.getCurrentPhone();
        log.info("Super admin [{}] reviewing registration ID: {} with action: {}", logMasker.maskPhone(reviewerPhone), id, request.getAction());
        SchoolRegistrationResponse response = registrationService.reviewRegistration(id, request, reviewerPhone);
        return ResponseEntity.ok(ApiResponse.success(response, "Registration " + request.getAction() + "ed successfully"));
    }
}
