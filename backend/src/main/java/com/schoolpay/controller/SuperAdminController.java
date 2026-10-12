package com.schoolpay.controller;

import com.schoolpay.dto.AdminResponse;
import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.CreateAdminRequest;
import com.schoolpay.dto.CreateSchoolRequest;
import com.schoolpay.dto.SchoolResponse;
import com.schoolpay.dto.SystemAnalyticsResponse;
import com.schoolpay.service.AdminService;
import com.schoolpay.service.AnalyticsService;
import com.schoolpay.service.SchoolService;
import com.schoolpay.service.SubscriptionService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/superadmin")
@PreAuthorize("hasRole('SUPER_ADMIN')")
public class SuperAdminController {

    private final SchoolService schoolService;
    private final AdminService adminService;
    private final com.schoolpay.service.NotificationService notificationService;
    private final SubscriptionService subscriptionService;
    private final AnalyticsService analyticsService;

    public SuperAdminController(SchoolService schoolService, AdminService adminService,
                                com.schoolpay.service.NotificationService notificationService,
                                SubscriptionService subscriptionService,
                                AnalyticsService analyticsService) {
        this.schoolService = schoolService;
        this.adminService = adminService;
        this.notificationService = notificationService;
        this.subscriptionService = subscriptionService;
        this.analyticsService = analyticsService;
    }

    // Schools endpoints
    @PostMapping("/schools")
    public ResponseEntity<ApiResponse<SchoolResponse>> createSchool(@Valid @RequestBody CreateSchoolRequest request) {
        SchoolResponse schoolResponse = schoolService.createSchool(request);
        return ResponseEntity.ok(ApiResponse.success(schoolResponse, "School created successfully"));
    }

    @GetMapping("/schools")
    public ResponseEntity<ApiResponse<List<SchoolResponse>>> getAllSchools() {
        List<SchoolResponse> schools = schoolService.getAllSchools();
        return ResponseEntity.ok(ApiResponse.success(schools, "Schools retrieved successfully"));
    }

    @GetMapping("/schools/{id}")
    public ResponseEntity<ApiResponse<SchoolResponse>> getSchoolById(@PathVariable Long id) {
        SchoolResponse schoolResponse = schoolService.getSchoolById(id);
        return ResponseEntity.ok(ApiResponse.success(schoolResponse, "School retrieved successfully"));
    }

    @PutMapping("/schools/{id}/subscription")
    public ResponseEntity<ApiResponse<SchoolResponse>> updateSchoolSubscription(
            @PathVariable Long id,
            @RequestParam String status) {
        SchoolResponse schoolResponse = schoolService.updateSchoolSubscription(id, status);
        return ResponseEntity.ok(ApiResponse.success(schoolResponse, "Subscription updated successfully"));
    }

    // POST /api/superadmin/schools/{schoolId}/start-trial
    @PostMapping("/schools/{schoolId}/start-trial")
    public ResponseEntity<ApiResponse<SchoolResponse>> startTrial(@PathVariable Long schoolId) {
        SchoolResponse school = subscriptionService.startTrial(schoolId);
        return ResponseEntity.ok(ApiResponse.success(school, "Trial started successfully"));
    }

    // Admins endpoints
    @PostMapping("/admins")
    public ResponseEntity<ApiResponse<AdminResponse>> createAdmin(@Valid @RequestBody CreateAdminRequest request) {
        AdminResponse adminResponse = adminService.createAdmin(request);
        return ResponseEntity.ok(ApiResponse.success(adminResponse, "Admin created successfully"));
    }

    @GetMapping("/admins")
    public ResponseEntity<ApiResponse<List<AdminResponse>>> getAllAdmins() {
        List<AdminResponse> admins = adminService.getAllAdmins();
        return ResponseEntity.ok(ApiResponse.success(admins, "Admins retrieved successfully"));
    }

    @GetMapping("/admins/school/{schoolId}")
    public ResponseEntity<ApiResponse<List<AdminResponse>>> getAdminsBySchool(@PathVariable Long schoolId) {
        List<AdminResponse> admins = adminService.getAdminsBySchool(schoolId);
        return ResponseEntity.ok(ApiResponse.success(admins, "Admins retrieved successfully"));
    }

    @PutMapping("/admins/{id}/toggle")
    public ResponseEntity<ApiResponse<AdminResponse>> toggleAdminActive(@PathVariable Long id) {
        AdminResponse adminResponse = adminService.toggleAdminActive(id);
        return ResponseEntity.ok(ApiResponse.success(adminResponse, "Admin status updated successfully"));
    }

    // GET /api/superadmin/sms/test
    // Super admin only — sends a test SMS to verify config
    // Query param: phone (the number to test with)
    @GetMapping("/sms/test")
    public ResponseEntity<ApiResponse<String>> testSms(@RequestParam String phone) {
        notificationService.sendSms(phone,
            "SchoolPay SMS test — if you receive this, SMS is configured correctly!",
            "test");
        return ResponseEntity.ok(ApiResponse.success(
            "SMS sent (check logs in sandbox mode)",
            "Test SMS dispatched"));
    }

    // GET /api/superadmin/analytics
    // Query param: year (default current year)
    // Returns ApiResponse<SystemAnalyticsResponse>
    @GetMapping("/analytics")
    public ResponseEntity<ApiResponse<SystemAnalyticsResponse>> getSystemAnalytics(
            @RequestParam(required = false) Integer year) {
        int targetYear = year != null ? year : LocalDate.now().getYear();
        SystemAnalyticsResponse analytics = analyticsService.getSystemAnalytics(targetYear);
        return ResponseEntity.ok(ApiResponse.success(analytics, "System analytics retrieved"));
    }
}
