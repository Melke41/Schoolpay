package com.schoolpay.controller;

import com.schoolpay.dto.AdminResponse;
import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.CreateAdminRequest;
import com.schoolpay.dto.CreateSchoolRequest;
import com.schoolpay.dto.SchoolResponse;
import com.schoolpay.dto.PagedResponse;
import com.schoolpay.dto.SystemAnalyticsResponse;
import com.schoolpay.service.AdminService;
import com.schoolpay.service.AnalyticsService;
import com.schoolpay.service.SchoolService;
import com.schoolpay.service.SubscriptionService;
import com.schoolpay.dto.AuditLogResponse;
import com.schoolpay.service.AuditLogService;
import com.schoolpay.dto.PaymentReviewDto;
import com.schoolpay.dto.ResolvePaymentReviewRequest;
import com.schoolpay.model.ReconciliationRun;
import com.schoolpay.service.PaymentReviewService;
import com.schoolpay.service.ReconciliationService;
import com.schoolpay.service.RateLimitService;
import com.schoolpay.util.SecurityUtil;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import com.schoolpay.dto.AppMetrics;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;

import com.schoolpay.dto.RegionalSummary;
import com.schoolpay.service.ReportService;
import org.springframework.http.HttpHeaders;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.cache.caffeine.CaffeineCache;
import com.github.benmanes.caffeine.cache.stats.CacheStats;

@Slf4j
@RestController
@RequestMapping("/api/superadmin")
@PreAuthorize("hasRole('SUPER_ADMIN')")
@com.schoolpay.annotation.CrossTenantAccess(reason = "SUPER_ADMIN platform-level administration across all schools")
public class SuperAdminController {

    private final SchoolService schoolService;
    private final AdminService adminService;
    private final com.schoolpay.service.NotificationService notificationService;
    private final SubscriptionService subscriptionService;
    private final AnalyticsService analyticsService;
    private final ReportService reportService;

    @Autowired(required = false)
    private PaymentReviewService paymentReviewService;

    @Autowired(required = false)
    private ReconciliationService reconciliationService;

    @Autowired(required = false)
    private RateLimitService rateLimitService;

    @Autowired(required = false)
    private CacheManager cacheManager;

    @Autowired(required = false)
    private AuditLogService auditLogService;

    @Autowired(required = false)
    private SecurityUtil securityUtil;

    @Autowired(required = false)
    private MeterRegistry meterRegistry;

    @Autowired(required = false)
    private com.schoolpay.service.PlatformFeeLedgerService platformFeeLedgerService;

    public SuperAdminController(SchoolService schoolService, AdminService adminService,
                                com.schoolpay.service.NotificationService notificationService,
                                SubscriptionService subscriptionService,
                                AnalyticsService analyticsService,
                                ReportService reportService) {
        this.schoolService = schoolService;
        this.adminService = adminService;
        this.notificationService = notificationService;
        this.subscriptionService = subscriptionService;
        this.analyticsService = analyticsService;
        this.reportService = reportService;
    }

    // GET /api/superadmin/audit-logs
    @GetMapping("/audit-logs")
    public ResponseEntity<ApiResponse<PagedResponse<AuditLogResponse>>>
            getAllAuditLogs(
                @RequestParam(defaultValue = "0") 
                    int page,
                @RequestParam(defaultValue = "50") 
                    int size) {

        size = Math.min(size, 100);

        PagedResponse<AuditLogResponse> response = 
            auditLogService.getAllAuditLogs(page, size);

        return ResponseEntity.ok(ApiResponse.success(
            response, "Audit logs retrieved"));
    }

    // Schools endpoints
    @PostMapping("/schools")
    public ResponseEntity<ApiResponse<SchoolResponse>> createSchool(
            @Valid @RequestBody CreateSchoolRequest request,
            HttpServletRequest httpRequest) {
        SchoolResponse schoolResponse = schoolService.createSchool(request);
        if (auditLogService != null) {
            String actorPhone = securityUtil != null ? securityUtil.getCurrentPhone() : null;
            Long actorId = securityUtil != null ? securityUtil.getCurrentAdminId() : null;
            String ipAddress = getClientIp(httpRequest);
            auditLogService.logAdminAction(
                actorPhone, "SUPER_ADMIN", actorId, null,
                "SCHOOL_CREATED", "SCHOOL", schoolResponse.getId(),
                null, schoolResponse, ipAddress);
        }
        return ResponseEntity.ok(ApiResponse.success(schoolResponse, "School created successfully"));
    }

    @GetMapping("/schools")
    public ResponseEntity<ApiResponse<List<SchoolResponse>>> getSchools(
            @RequestParam(required = false) String region,
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search) {

        List<SchoolResponse> schools;

        if (search != null && !search.isBlank()) {
            schools = schoolService.searchSchoolsByName(search.trim());
        } else if (region != null && !region.isBlank()) {
            schools = schoolService.getSchoolsByRegion(region.trim());
        } else if (city != null && !city.isBlank()) {
            schools = schoolService.getSchoolsByCity(city.trim());
        } else {
            schools = schoolService.getAllSchools();
        }

        // If both region and city were provided (e.g. searched or filtered by region first), refine by city as well
        if (city != null && !city.isBlank() && (region != null || (search != null && !search.isBlank()))) {
            schools = schools.stream()
                .filter(s -> city.equalsIgnoreCase(s.getCity()))
                .collect(Collectors.toList());
        }

        // Filter by status if provided
        if (status != null && !status.isBlank()) {
            schools = schools.stream()
                .filter(s -> status.equalsIgnoreCase(s.getSubscriptionStatus()))
                .collect(Collectors.toList());
        }

        return ResponseEntity.ok(ApiResponse.success(schools, "Schools retrieved"));
    }

    // GET /api/superadmin/schools/regional-summary
    // Regional breakdown for analytics
    @GetMapping("/schools/regional-summary")
    public ResponseEntity<ApiResponse<List<RegionalSummary>>> getRegionalSummary() {
        List<RegionalSummary> summaries = schoolService.getRegionalSummaries();
        return ResponseEntity.ok(ApiResponse.success(summaries, "Regional summary retrieved"));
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

    @PutMapping("/schools/{id}")
    public ResponseEntity<ApiResponse<SchoolResponse>> updateSchool(
            @PathVariable Long id,
            @RequestBody com.schoolpay.dto.UpdateSchoolRequest request,
            HttpServletRequest httpRequest) {
        SchoolResponse schoolResponse = schoolService.updateSchool(id, request);
        if (auditLogService != null) {
            String actorPhone = securityUtil != null ? securityUtil.getCurrentPhone() : null;
            Long actorId = securityUtil != null ? securityUtil.getCurrentAdminId() : null;
            String ipAddress = getClientIp(httpRequest);
            auditLogService.logAdminAction(
                actorPhone, "SUPER_ADMIN", actorId, schoolResponse.getId(),
                "SCHOOL_UPDATED", "SCHOOL", schoolResponse.getId(),
                null, schoolResponse, ipAddress);
        }
        return ResponseEntity.ok(ApiResponse.success(schoolResponse, "School updated successfully"));
    }

    // POST /api/superadmin/schools/{schoolId}/start-trial
    @PostMapping("/schools/{schoolId}/start-trial")
    public ResponseEntity<ApiResponse<SchoolResponse>> startTrial(@PathVariable Long schoolId) {
        SchoolResponse school = subscriptionService.startTrial(schoolId);
        return ResponseEntity.ok(ApiResponse.success(school, "Trial started successfully"));
    }

    // Admins endpoints
    @PostMapping("/admins")
    public ResponseEntity<ApiResponse<AdminResponse>> createAdmin(
            @Valid @RequestBody CreateAdminRequest request,
            HttpServletRequest httpRequest) {
        AdminResponse adminResponse = adminService.createAdmin(request);
        if (auditLogService != null) {
            String actorPhone = securityUtil != null ? securityUtil.getCurrentPhone() : null;
            Long actorId = securityUtil != null ? securityUtil.getCurrentAdminId() : null;
            String ipAddress = getClientIp(httpRequest);
            auditLogService.logAdminAction(
                actorPhone, "SUPER_ADMIN", actorId, adminResponse.getSchoolId(),
                "ADMIN_CREATED", "ADMIN", adminResponse.getId(),
                null, adminResponse, ipAddress);
        }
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

    // GET /api/superadmin/reports/system-summary
    @GetMapping("/reports/system-summary")
    public ResponseEntity<byte[]> getSystemSummary(
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) Integer year,
            @RequestParam(defaultValue = "xlsx") String format) {
        LocalDate now = LocalDate.now();
        int targetMonth = month != null ? month : now.getMonthValue();
        int targetYear = year != null ? year : now.getYear();
        byte[] bytes = reportService.generateSystemSummary(targetMonth, targetYear, format);
        String ext = "pdf".equalsIgnoreCase(format) ? "pdf" : "xlsx";
        String mediaType = "pdf".equalsIgnoreCase(format) ? "application/pdf"
                : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        String filename = String.format("SchoolPay-System-Summary-%d-%d.%s", targetMonth, targetYear, ext);

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .header(HttpHeaders.CONTENT_TYPE, mediaType)
                .body(bytes);
    }

    // GET /api/superadmin/reports/revenue
    @GetMapping("/reports/revenue")
    public ResponseEntity<byte[]> getRevenueReport(
            @RequestParam(required = false) Integer year,
            @RequestParam(defaultValue = "xlsx") String format) {
        int targetYear = year != null ? year : LocalDate.now().getYear();
        byte[] bytes = reportService.generateRevenueReport(targetYear, format);
        String ext = "pdf".equalsIgnoreCase(format) ? "pdf" : "xlsx";
        String mediaType = "pdf".equalsIgnoreCase(format) ? "application/pdf"
                : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        String filename = String.format("SchoolPay-Revenue-%d.%s", targetYear, ext);

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .header(HttpHeaders.CONTENT_TYPE, mediaType)
                .body(bytes);
    }

    // GET /api/superadmin/reports/schools-performance
    @GetMapping("/reports/schools-performance")
    public ResponseEntity<byte[]> getSchoolsPerformanceReport(
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) Integer year,
            @RequestParam(defaultValue = "xlsx") String format) {
        LocalDate now = LocalDate.now();
        int targetMonth = month != null ? month : now.getMonthValue();
        int targetYear = year != null ? year : now.getYear();
        byte[] bytes = reportService.generateSchoolsPerformanceReport(targetMonth, targetYear, format);
        String ext = "xlsx";
        String mediaType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        String filename = String.format("SchoolPay-Schools-Performance-%d-%d.%s", targetMonth, targetYear, ext);

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .header(HttpHeaders.CONTENT_TYPE, mediaType)
                .body(bytes);
    }

    // GET /api/superadmin/metrics
    // Returns key application metrics
    // SUPER_ADMIN only
    @GetMapping("/metrics")
    public ResponseEntity<ApiResponse<AppMetrics>> getMetrics() {
        AppMetrics metrics = new AppMetrics();

        // Get counters from Micrometer
        if (meterRegistry != null) {
            try {
                Counter paymentCounter = meterRegistry
                    .find("schoolpay.payments.total")
                    .counter();
                metrics.setTotalPaymentsProcessed(
                    paymentCounter != null 
                        ? (long) paymentCounter.count() : 0L);

                Counter loginSuccess = meterRegistry
                    .find("schoolpay.auth.login.success")
                    .counter();
                metrics.setTotalLoginSuccesses(
                    loginSuccess != null 
                        ? (long) loginSuccess.count() : 0L);

                Counter loginFail = meterRegistry
                    .find("schoolpay.auth.login.failure")
                    .counter();
                metrics.setTotalLoginFailures(
                    loginFail != null 
                        ? (long) loginFail.count() : 0L);

                Counter smsCounter = meterRegistry
                    .find("schoolpay.sms.sent")
                    .counter();
                metrics.setTotalSmsSent(
                    smsCounter != null 
                        ? (long) smsCounter.count() : 0L);

            } catch (Exception e) {
                log.error("Failed to read metrics: {}", e.getMessage());
            }
        } else {
            metrics.setTotalPaymentsProcessed(0L);
            metrics.setTotalLoginSuccesses(0L);
            metrics.setTotalLoginFailures(0L);
            metrics.setTotalSmsSent(0L);
        }

        metrics.setTimestamp(LocalDateTime.now());
        return ResponseEntity.ok(ApiResponse.success(
            metrics, "Application metrics retrieved"));
    }

    // GET /api/superadmin/cache/stats
    // Returns cache hit/miss stats for monitoring
    @GetMapping("/cache/stats")
    public ResponseEntity<ApiResponse<java.util.Map<String, Object>>> getCacheStats() {
        java.util.Map<String, Object> stats = new java.util.HashMap<>();

        if (cacheManager != null) {
            cacheManager.getCacheNames().forEach(name -> {
                Cache cache = cacheManager.getCache(name);
                if (cache instanceof CaffeineCache) {
                    com.github.benmanes.caffeine.cache.Cache<Object, Object> nativeCache =
                            ((CaffeineCache) cache).getNativeCache();
                    CacheStats cacheStats = nativeCache.stats();

                    java.util.Map<String, Object> cacheInfo = new java.util.HashMap<>();
                    cacheInfo.put("size", nativeCache.estimatedSize());
                    cacheInfo.put("hitRate", Math.round(cacheStats.hitRate() * 100) + "%");
                    cacheInfo.put("hitCount", cacheStats.hitCount());
                    cacheInfo.put("missCount", cacheStats.missCount());
                    cacheInfo.put("evictionCount", cacheStats.evictionCount());

                    stats.put(name, cacheInfo);
                }
            });
        }

        return ResponseEntity.ok(ApiResponse.success(stats, "Cache statistics retrieved"));
    }

    // DELETE /api/superadmin/cache/clear
    // Clears all caches — for debugging only
    @DeleteMapping("/cache/clear")
    public ResponseEntity<ApiResponse<String>> clearAllCaches() {
        if (cacheManager != null) {
            cacheManager.getCacheNames().forEach(name -> {
                Cache cache = cacheManager.getCache(name);
                if (cache != null) {
                    cache.clear();
                }
            });
        }

        log.warn("All caches cleared by super admin");

        return ResponseEntity.ok(ApiResponse.success("All caches cleared", "Cache cleared successfully"));
    }

    // --- Payment Reviews Endpoints ---
    @GetMapping("/payment-reviews")
    public ResponseEntity<ApiResponse<PagedResponse<PaymentReviewDto>>> getPaymentReviews(
            @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        if (paymentReviewService == null) {
            return ResponseEntity.ok(ApiResponse.success(PagedResponse.from(org.springframework.data.domain.Page.empty()), "Reviews unavailable"));
        }
        PagedResponse<PaymentReviewDto> reviews = paymentReviewService.getPagedReviews(status, page, size);
        return ResponseEntity.ok(ApiResponse.success(reviews, "Payment reviews retrieved"));
    }

    @GetMapping("/payment-reviews/pending-count")
    public ResponseEntity<ApiResponse<Long>> getPendingPaymentReviewsCount() {
        long count = paymentReviewService != null ? paymentReviewService.getPendingCount() : 0L;
        return ResponseEntity.ok(ApiResponse.success(count, "Pending payment reviews count retrieved"));
    }

    @PutMapping("/payment-reviews/{id}/resolve")
    public ResponseEntity<ApiResponse<PaymentReviewDto>> resolvePaymentReview(
            @PathVariable Long id,
            @Valid @RequestBody ResolvePaymentReviewRequest request,
            HttpServletRequest httpRequest) {
        Long adminId = securityUtil != null ? securityUtil.getCurrentAdminId() : null;
        PaymentReviewDto resolved = paymentReviewService.resolveReview(id, request, adminId);
        return ResponseEntity.ok(ApiResponse.success(resolved, "Payment review resolved successfully"));
    }

    // --- Reconciliation Endpoints ---
    @GetMapping("/reconciliation/runs")
    public ResponseEntity<ApiResponse<List<ReconciliationRun>>> getReconciliationRuns() {
        List<ReconciliationRun> runs = reconciliationService != null ? reconciliationService.getRecentRuns() : List.of();
        return ResponseEntity.ok(ApiResponse.success(runs, "Reconciliation runs retrieved"));
    }

    @PostMapping("/reconciliation/run")
    public ResponseEntity<ApiResponse<ReconciliationRun>> triggerReconciliation(HttpServletRequest httpRequest) {
        String adminPhone = securityUtil != null ? securityUtil.getCurrentPhone() : "SUPER_ADMIN";
        Long adminId = securityUtil != null ? securityUtil.getCurrentAdminId() : null;
        if (rateLimitService != null) {
            rateLimitService.checkReconciliationRateLimit(adminPhone != null ? adminPhone : "SUPER_ADMIN");
        }

        ReconciliationRun run = reconciliationService != null ? reconciliationService.executeReconciliation() : null;
        if (auditLogService != null && run != null) {
            auditLogService.logAdminAction(
                    adminPhone, "SUPER_ADMIN", adminId, null,
                    "RECONCILIATION_TRIGGERED", "RECONCILIATION", run.getId(),
                    null, run, getClientIp(httpRequest)
            );
        }
        return ResponseEntity.ok(ApiResponse.success(run, "Reconciliation executed successfully"));
    }

    // ── Platform Fee Settings & Ledger ──────────────────────────────────────────

    @GetMapping("/schools/{id}/fee-settings")
    public ResponseEntity<ApiResponse<com.schoolpay.dto.SchoolFeeSettingsDto>> getSchoolFeeSettings(
            @PathVariable("id") Long id) {
        var settings = platformFeeLedgerService != null ? platformFeeLedgerService.getSchoolFeeSettings(id) : null;
        return ResponseEntity.ok(ApiResponse.success(settings, "School fee settings retrieved successfully"));
    }

    @PutMapping("/schools/{id}/fee-settings")
    public ResponseEntity<ApiResponse<com.schoolpay.dto.SchoolFeeSettingsDto>> updateSchoolFeeSettings(
            @PathVariable("id") Long id,
            @Valid @RequestBody com.schoolpay.dto.SchoolFeeSettingsDto dto) {
        Long superAdminId = securityUtil != null ? securityUtil.getCurrentAdminId() : null;
        String superAdminPhone = securityUtil != null ? securityUtil.getCurrentPhone() : null;
        var settings = platformFeeLedgerService != null ? platformFeeLedgerService.updateSchoolFeeSettings(id, superAdminId, superAdminPhone, dto) : null;
        return ResponseEntity.ok(ApiResponse.success(settings, "School fee settings updated successfully"));
    }

    @GetMapping("/platform-fees/summary")
    public ResponseEntity<ApiResponse<List<com.schoolpay.dto.PlatformFeeSummaryDto>>> getPlatformFeeSummary(
            @RequestParam(value = "month", required = false) Integer month,
            @RequestParam(value = "year", required = false) Integer year) {
        var summary = platformFeeLedgerService != null ? platformFeeLedgerService.getMonthlySummary(month, year) : List.<com.schoolpay.dto.PlatformFeeSummaryDto>of();
        return ResponseEntity.ok(ApiResponse.success(summary, "Platform fee summary retrieved successfully"));
    }

    @GetMapping("/platform-fees/export")
    public ResponseEntity<byte[]> exportPlatformFees(
            @RequestParam(value = "month", required = false) Integer month,
            @RequestParam(value = "year", required = false) Integer year) {
        int targetMonth = month != null ? month : com.schoolpay.fee.DueDateCalculator.getTodayInAddis().getMonthValue();
        int targetYear = year != null ? year : com.schoolpay.fee.DueDateCalculator.getTodayInAddis().getYear();
        var summary = platformFeeLedgerService != null ? platformFeeLedgerService.getMonthlySummary(targetMonth, targetYear) : List.<com.schoolpay.dto.PlatformFeeSummaryDto>of();
        byte[] excel = reportService.generatePlatformFeeSummaryExcel(summary, targetMonth, targetYear);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"platform_fees_" + targetYear + "_" + targetMonth + ".xlsx\"")
                .header(HttpHeaders.CONTENT_TYPE, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
                .body(excel);
    }

    private String getClientIp(HttpServletRequest request) {
        if (request == null) return "system";
        String xForwardedFor = request.getHeader("X-Forwarded-For");
        if (xForwardedFor != null && !xForwardedFor.isEmpty()) {
            return xForwardedFor.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
