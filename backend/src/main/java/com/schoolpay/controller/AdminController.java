package com.schoolpay.controller;

import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.PagedResponse;
import com.schoolpay.dto.CreateStudentRequest;
import com.schoolpay.dto.StudentResponse;
import com.schoolpay.dto.UpdateStudentRequest;
import com.schoolpay.dto.PaymentResponse;
import com.schoolpay.dto.PaymentSummaryResponse;
import com.schoolpay.dto.RecordCashPaymentRequest;
import com.schoolpay.dto.DashboardStatsResponse;
import com.schoolpay.dto.StudentFeeStatusResponse;
import com.schoolpay.dto.ReminderResult;
import com.schoolpay.service.DashboardService;
import com.schoolpay.service.FeeTypeService;
import com.schoolpay.service.NotificationService;
import com.schoolpay.service.PaymentService;
import com.schoolpay.service.ReceiptService;
import com.schoolpay.service.ReportService;
import com.schoolpay.service.StudentService;
import com.schoolpay.util.SecurityUtil;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import com.schoolpay.dto.SubscriptionResponse;
import com.schoolpay.dto.TrialStatusResponse;
import com.schoolpay.dto.SchoolAnalyticsResponse;
import com.schoolpay.dto.AuditLogResponse;
import com.schoolpay.dto.SchoolBrandingRequest;
import com.schoolpay.dto.SchoolBrandingResponse;
import com.schoolpay.service.SubscriptionService;
import com.schoolpay.service.AuditLogService;
import com.schoolpay.service.SchoolService;
import org.springframework.web.multipart.MultipartFile;

import com.schoolpay.dto.CsvImportResult;
import com.schoolpay.model.ImportJob;
import com.schoolpay.service.CsvImportService;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.Month;
import java.time.format.TextStyle;
import java.util.List;
import java.util.Locale;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasAnyRole('SCHOOL_ADMIN','SUPER_ADMIN')")
@RequiredArgsConstructor
public class AdminController {

    private final StudentService studentService;
    private final SecurityUtil securityUtil;
    private final FeeTypeService feeTypeService;
    private final PaymentService paymentService;
    private final DashboardService dashboardService;
    private final ReceiptService receiptService;
    private final ReportService reportService;
    private final NotificationService notificationService;
    private final SubscriptionService subscriptionService;
    private final com.schoolpay.service.AnalyticsService analyticsService;
    private final AuditLogService auditLogService;
    private final SchoolService schoolService;
    private final CsvImportService csvImportService;
    private final com.schoolpay.service.ChargeAdminService chargeAdminService;
    private final com.schoolpay.service.ChargeService chargeService;
    private final com.schoolpay.service.LateFeeService lateFeeService;
    private final com.schoolpay.service.PlatformFeeLedgerService platformFeeLedgerService;

    @PostMapping("/students")
    public ResponseEntity<ApiResponse<StudentResponse>> createStudent(@Valid @RequestBody CreateStudentRequest request) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        securityUtil.checkSchoolSubscription(schoolId);
        StudentResponse response = studentService.createStudent(request, schoolId);
        return ResponseEntity.ok(ApiResponse.success(response, "Student created successfully"));
    }

    // Students endpoint — add pagination params
    @GetMapping("/students")
    public ResponseEntity<ApiResponse<PagedResponse<StudentResponse>>>
            getStudents(
                @RequestParam(defaultValue = "0") 
                    int page,
                @RequestParam(defaultValue = "20") 
                    int size,
                @RequestParam(required = false) 
                    String search) {

        // Cap size at 100 — never allow huge requests
        size = Math.min(size, 100);

        Long schoolId = securityUtil.getCurrentSchoolId();
        PagedResponse<StudentResponse> response = 
            studentService.getActiveStudents(
                schoolId, page, size, search);

        return ResponseEntity.ok(ApiResponse.success(
            response, "Students retrieved"));
    }

    @GetMapping("/students/active")
    public ResponseEntity<ApiResponse<List<StudentResponse>>> getActiveStudentsBySchool() {
        Long schoolId = securityUtil.getCurrentSchoolId();
        List<StudentResponse> students = studentService.getActiveStudentsBySchool(schoolId);
        return ResponseEntity.ok(ApiResponse.success(students, "Active students retrieved successfully"));
    }

    @GetMapping("/students/{id}")
    public ResponseEntity<ApiResponse<StudentResponse>> getStudentById(@PathVariable Long id) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        StudentResponse response = studentService.getStudentById(id, schoolId);
        return ResponseEntity.ok(ApiResponse.success(response, "Student retrieved successfully"));
    }

    @GetMapping("/students/{studentId}/fee-status")
    public ResponseEntity<ApiResponse<StudentFeeStatusResponse>> getStudentFeeStatus(@PathVariable Long studentId) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        StudentFeeStatusResponse status = studentService.getStudentFeeStatus(studentId, schoolId);
        return ResponseEntity.ok(ApiResponse.success(status, "Student fee status retrieved"));
    }

    @PutMapping("/students/{id}")
    public ResponseEntity<ApiResponse<StudentResponse>> updateStudent(
            @PathVariable Long id,
            @RequestBody UpdateStudentRequest request) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        StudentResponse response = studentService.updateStudent(id, request, schoolId);
        return ResponseEntity.ok(ApiResponse.success(response, "Student updated successfully"));
    }

    @PutMapping("/students/{id}/deactivate")
    public ResponseEntity<ApiResponse<StudentResponse>> deactivateStudent(@PathVariable Long id) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        StudentResponse response = studentService.deactivateStudent(id, schoolId);
        return ResponseEntity.ok(ApiResponse.success(response, "Student deactivated successfully"));
    }

    @PutMapping("/students/{id}/reactivate")
    public ResponseEntity<ApiResponse<StudentResponse>> reactivateStudent(@PathVariable Long id) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        StudentResponse response = studentService.reactivateStudent(id, schoolId);
        return ResponseEntity.ok(ApiResponse.success(response, "Student reactivated successfully"));
    }

    // POST /api/admin/students/import
    // Now returns ImportJob immediately (fast)
    // Frontend polls /import/status/{jobId}
    @PostMapping(value = "/students/import",
        consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<ImportJob>> importStudents(
            @RequestParam("file") MultipartFile file) throws IOException {

        Long schoolId = securityUtil.getCurrentSchoolId();
        securityUtil.checkSchoolSubscription(schoolId);
        String actorPhone = securityUtil.getCurrentPhone();

        ImportJob job = csvImportService
            .initiateImport(file, schoolId, actorPhone);

        return ResponseEntity.ok(ApiResponse.success(
            job, "Import started — " + 
            job.getTotalRows() + " rows queued"));
    }

    // GET /api/admin/students/import/status/{jobId}
    // Poll this endpoint for progress
    @GetMapping("/students/import/status/{jobId}")
    public ResponseEntity<ApiResponse<ImportJob>> getImportStatus(
            @PathVariable Long jobId) {

        Long schoolId = securityUtil.getCurrentSchoolId();
        ImportJob job = csvImportService
            .getJobStatus(jobId, schoolId);

        return ResponseEntity.ok(ApiResponse.success(
            job, "Import status retrieved"));
    }

    // GET /api/admin/students/import/history
    // Recent import jobs for this school
    @GetMapping("/students/import/history")
    public ResponseEntity<ApiResponse<List<ImportJob>>> getImportHistory() {

        Long schoolId = securityUtil.getCurrentSchoolId();
        List<ImportJob> history = csvImportService
            .getImportHistory(schoolId);

        return ResponseEntity.ok(ApiResponse.success(
            history, "Import history retrieved"));
    }

    // GET /api/admin/students/import/template
    // Returns the CSV template file for download
    @GetMapping("/students/import/template")
    public ResponseEntity<byte[]> downloadTemplate() {
        String template = 
            "full_name,grade,parent_name," +
            "parent_phone,has_bus\n" +
            "Abebe Kebede,Grade 5,Kebede Alemu," +
            "0911111111,yes\n" +
            "Sara Tadesse,Grade 4,Tadesse Bekele," +
            "0922222222,no\n" +
            "Dawit Haile,Grade 5,Haile Gebre," +
            "0933333333,yes\n";

        byte[] bytes = template.getBytes(
            StandardCharsets.UTF_8);

        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION,
                "attachment; filename=\"" +
                "schoolpay-student-import-template.csv\"")
            .contentType(MediaType.parseMediaType(
                "text/csv"))
            .body(bytes);
    }

    // Fee type endpoints
    @PostMapping("/fees")
    public ResponseEntity<ApiResponse<com.schoolpay.dto.FeeTypeResponse>> createFeeType(@Valid @RequestBody com.schoolpay.dto.CreateFeeTypeRequest request) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        securityUtil.checkSchoolSubscription(schoolId);
        com.schoolpay.dto.FeeTypeResponse resp = feeTypeService.createFeeType(request, schoolId);
        return ResponseEntity.ok(ApiResponse.success(resp, "Fee type created successfully"));
    }

    @GetMapping("/fees")
    public ResponseEntity<ApiResponse<java.util.List<com.schoolpay.dto.FeeTypeResponse>>> getFeeTypes() {
        Long schoolId = securityUtil.getCurrentSchoolId();
        java.util.List<com.schoolpay.dto.FeeTypeResponse> list = feeTypeService.getFeeTypesBySchool(schoolId);
        return ResponseEntity.ok(ApiResponse.success(list, "Fee types retrieved successfully"));
    }

    @GetMapping("/fees/active")
    public ResponseEntity<ApiResponse<java.util.List<com.schoolpay.dto.FeeTypeResponse>>> getActiveFeeTypes() {
        Long schoolId = securityUtil.getCurrentSchoolId();
        java.util.List<com.schoolpay.dto.FeeTypeResponse> list = feeTypeService.getActiveFeeTypes(schoolId);
        return ResponseEntity.ok(ApiResponse.success(list, "Active fee types retrieved successfully"));
    }

    @PutMapping("/fees/{id}/deactivate")
    public ResponseEntity<ApiResponse<com.schoolpay.dto.FeeTypeResponse>> deactivateFeeType(@PathVariable Long id) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        com.schoolpay.dto.FeeTypeResponse resp = feeTypeService.deactivateFeeType(id, schoolId);
        return ResponseEntity.ok(ApiResponse.success(resp, "Fee type deactivated successfully"));
    }

    @PutMapping("/fees/{id}/reactivate")
    public ResponseEntity<ApiResponse<com.schoolpay.dto.FeeTypeResponse>> reactivateFeeType(@PathVariable Long id) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        com.schoolpay.dto.FeeTypeResponse resp = feeTypeService.reactivateFeeType(id, schoolId);
        return ResponseEntity.ok(ApiResponse.success(resp, "Fee type reactivated successfully"));
    }

    @PostMapping("/payments/cash/preview")
    public ResponseEntity<ApiResponse<com.schoolpay.dto.CashPaymentPreviewResponse>> previewCashPayment(@Valid @RequestBody RecordCashPaymentRequest request) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        securityUtil.checkSchoolSubscription(schoolId);
        com.schoolpay.dto.CashPaymentPreviewResponse response = paymentService.previewCashPayment(request, schoolId);
        return ResponseEntity.ok(ApiResponse.success(response, "Cash payment preview generated successfully"));
    }

    // Payment endpoints
    @PostMapping("/payments/cash")
    public ResponseEntity<ApiResponse<PaymentResponse>> recordCashPayment(@Valid @RequestBody RecordCashPaymentRequest request) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        securityUtil.checkSchoolSubscription(schoolId);
        Long adminId = securityUtil.getCurrentAdminId();
        PaymentResponse response = paymentService.recordCashPayment(request, schoolId, adminId);
        return ResponseEntity.ok(ApiResponse.success(response, "Cash payment recorded successfully"));
    }

    // Payments endpoint — add pagination params
    @GetMapping("/payments")
    public ResponseEntity<ApiResponse<PagedResponse<PaymentResponse>>>
            getPayments(
                @RequestParam(defaultValue = "0") 
                    int page,
                @RequestParam(defaultValue = "20") 
                    int size,
                @RequestParam(required = false) 
                    Integer month,
                @RequestParam(required = false) 
                    Integer year) {

        size = Math.min(size, 100);

        Long schoolId = securityUtil.getCurrentSchoolId();
        PagedResponse<PaymentResponse> response = 
            paymentService.getPaymentsBySchool(
                schoolId, month, year, page, size);

        return ResponseEntity.ok(ApiResponse.success(
            response, "Payments retrieved"));
    }

    @GetMapping("/payments/student/{studentId}")
    public ResponseEntity<ApiResponse<List<PaymentResponse>>> getPaymentsByStudent(@PathVariable Long studentId) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        List<PaymentResponse> payments = paymentService.getPaymentsByStudent(studentId, schoolId);
        return ResponseEntity.ok(ApiResponse.success(payments, "Student payments retrieved successfully"));
    }

    @GetMapping("/payments/summary")
    public ResponseEntity<ApiResponse<PaymentSummaryResponse>> getPaymentSummary(
            @RequestParam Integer month,
            @RequestParam Integer year) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        PaymentSummaryResponse summary = paymentService.getMonthlyPaymentSummary(schoolId, month, year);
        return ResponseEntity.ok(ApiResponse.success(summary, "Payment summary retrieved successfully"));
    }

    @GetMapping("/payments/{paymentId}/receipt")
    public ResponseEntity<byte[]> downloadReceipt(@PathVariable Long paymentId) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        byte[] pdf = receiptService.generateReceipt(paymentId, schoolId);

        String filename = "SchoolPay-Receipt-" + paymentId + ".pdf";

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdf);
    }

    @GetMapping("/reports/daily-collections")
    public ResponseEntity<ApiResponse<List<com.schoolpay.dto.DailyCollection>>> dailyCollections(
            @RequestParam LocalDate day) {
        var rows = paymentService.dailyCollections(securityUtil.getCurrentSchoolId(), day);
        return ResponseEntity.ok(ApiResponse.success(rows, "Confirmed collections by payment method"));
    }

    @GetMapping("/reports/monthly")
    public ResponseEntity<byte[]> downloadMonthlyReport(
            @RequestParam Integer month,
            @RequestParam Integer year) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        Long adminId = securityUtil.getCurrentAdminId();

        byte[] excel = reportService.generateExcelReport(schoolId, month, year, adminId);

        String monthName = Month.of(month)
                .getDisplayName(TextStyle.FULL, Locale.ENGLISH);
        String filename = "SchoolPay-Report-" + monthName + "-" + year + ".xlsx";

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .body(excel);
    }

    // Dashboard endpoints
    @GetMapping({"/dashboard/stats", "/dashboard"})
    public ResponseEntity<ApiResponse<DashboardStatsResponse>> getDashboardStats() {
        Long schoolId = securityUtil.getCurrentSchoolId();
        DashboardStatsResponse stats = dashboardService.getDashboardStats(schoolId);
        return ResponseEntity.ok(ApiResponse.success(stats, "Dashboard statistics retrieved successfully"));
    }

    // Reminders
    @PostMapping("/reminders/bulk")
    public ResponseEntity<ApiResponse<ReminderResult>> sendBulkReminders(
            @RequestParam Integer month,
            @RequestParam Integer year) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        ReminderResult result = notificationService.sendBulkPaymentReminders(schoolId, month, year);
        return ResponseEntity.ok(ApiResponse.success(result, "Bulk reminders sent"));
    }

    @PostMapping("/reminders/student/{studentId}")
    public ResponseEntity<ApiResponse<String>> sendStudentReminder(
            @PathVariable Long studentId) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        String result = notificationService.sendSingleReminder(studentId, schoolId);
        return ResponseEntity.ok(ApiResponse.success(result, "Reminder sent"));
    }

    // Subscription status for current school
    @GetMapping("/subscription/current")
    public ResponseEntity<ApiResponse<SubscriptionResponse>> getCurrentSubscription() {
        Long schoolId = securityUtil.getCurrentSchoolId();
        LocalDate now = com.schoolpay.fee.DueDateCalculator.getTodayInAddis();
        SubscriptionResponse sub = subscriptionService.getCurrentSubscription(
                schoolId, now.getMonthValue(), now.getYear());
        return ResponseEntity.ok(ApiResponse.success(
                sub, "Current subscription retrieved"));
    }

    // GET /api/admin/trial/status
    @GetMapping("/trial/status")
    public ResponseEntity<ApiResponse<TrialStatusResponse>> getTrialStatus() {
        Long schoolId = securityUtil.getCurrentSchoolId();
        TrialStatusResponse status = subscriptionService.getTrialStatus(schoolId);
        return ResponseEntity.ok(ApiResponse.success(
                status, "Trial status retrieved"));
    }

    // GET /api/admin/analytics
    // Query param: year (default current year)
    // Returns ApiResponse<SchoolAnalyticsResponse>
    @GetMapping("/analytics")
    public ResponseEntity<ApiResponse<SchoolAnalyticsResponse>> getAnalytics(
            @RequestParam(required = false) Integer year) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        int targetYear = year != null ? year : LocalDate.now().getYear();
        SchoolAnalyticsResponse analytics = analyticsService.getSchoolAnalytics(schoolId, targetYear);
        return ResponseEntity.ok(ApiResponse.success(analytics, "Analytics retrieved"));
    }

    // GET /api/admin/reports/annual
    @GetMapping("/reports/annual")
    public ResponseEntity<byte[]> getAnnualReport(
            @RequestParam(required = false) Integer year,
            @RequestParam(defaultValue = "xlsx") String format) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        int targetYear = year != null ? year : LocalDate.now().getYear();
        byte[] bytes = reportService.generateAnnualReport(schoolId, targetYear, format);
        String ext = "pdf".equalsIgnoreCase(format) ? "pdf" : "xlsx";
        String mediaType = "pdf".equalsIgnoreCase(format) ? "application/pdf"
                : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        String filename = String.format("SchoolPay-Annual-Report-%d.%s", targetYear, ext);

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .header(HttpHeaders.CONTENT_TYPE, mediaType)
                .body(bytes);
    }

    // GET /api/admin/reports/student/{studentId}
    @GetMapping("/reports/student/{studentId}")
    public ResponseEntity<byte[]> getStudentLedger(
            @PathVariable Long studentId,
            @RequestParam(defaultValue = "xlsx") String format) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        byte[] bytes = reportService.generateStudentLedger(studentId, schoolId, format);
        String ext = "pdf".equalsIgnoreCase(format) ? "pdf" : "xlsx";
        String mediaType = "pdf".equalsIgnoreCase(format) ? "application/pdf"
                : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        String filename = String.format("SchoolPay-Student-Ledger-%d.%s", studentId, ext);

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .header(HttpHeaders.CONTENT_TYPE, mediaType)
                .body(bytes);
    }

    // GET /api/admin/reports/outstanding
    @GetMapping("/reports/outstanding")
    public ResponseEntity<byte[]> getOutstandingReport(
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) Integer year,
            @RequestParam(defaultValue = "xlsx") String format) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        LocalDate now = LocalDate.now();
        int targetMonth = month != null ? month : now.getMonthValue();
        int targetYear = year != null ? year : now.getYear();
        byte[] bytes = reportService.generateOutstandingFeesReport(schoolId, targetMonth, targetYear, format);
        String ext = "pdf".equalsIgnoreCase(format) ? "pdf" : "xlsx";
        String mediaType = "pdf".equalsIgnoreCase(format) ? "application/pdf"
                : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        String filename = String.format("SchoolPay-Outstanding-Fees-%d-%d.%s", targetMonth, targetYear, ext);

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .header(HttpHeaders.CONTENT_TYPE, mediaType)
                .body(bytes);
    }

    // GET /api/admin/reports/fee-summary
    @GetMapping("/reports/fee-summary")
    public ResponseEntity<byte[]> getFeeSummary(
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) Integer year,
            @RequestParam(defaultValue = "pdf") String format) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        LocalDate now = LocalDate.now();
        int targetMonth = month != null ? month : now.getMonthValue();
        int targetYear = year != null ? year : now.getYear();
        byte[] bytes = reportService.generateFeeCollectionSummary(schoolId, targetMonth, targetYear, format);
        String ext = "xlsx".equalsIgnoreCase(format) ? "xlsx" : "pdf";
        String mediaType = "xlsx".equalsIgnoreCase(format)
                ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                : "application/pdf";
        String filename = String.format("SchoolPay-Fee-Summary-%d-%d.%s", targetMonth, targetYear, ext);

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .header(HttpHeaders.CONTENT_TYPE, mediaType)
                .body(bytes);
    }

    // Audit logs endpoint — add pagination params
    @GetMapping("/audit-logs")
    public ResponseEntity<ApiResponse<PagedResponse<AuditLogResponse>>>
            getAuditLogs(
                @RequestParam(defaultValue = "0") 
                    int page,
                @RequestParam(defaultValue = "20") 
                    int size) {

        size = Math.min(size, 100);

        Long schoolId = securityUtil.getCurrentSchoolId();
        PagedResponse<AuditLogResponse> response = 
            auditLogService.getSchoolAuditLogs(
                schoolId, page, size);

        return ResponseEntity.ok(ApiResponse.success(
            response, "Audit logs retrieved"));
    }

    // GET /api/admin/audit-logs/payment/{paymentId}
    // Payment history for dispute resolution
    @GetMapping("/audit-logs/payment/{paymentId}")
    public ResponseEntity<ApiResponse<List<AuditLogResponse>>> getPaymentAuditLog(
            @PathVariable Long paymentId) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        paymentService.getPaymentById(paymentId, schoolId);
        List<AuditLogResponse> logs = auditLogService.getResourceHistory("PAYMENT", paymentId, schoolId);
        return ResponseEntity.ok(ApiResponse.success(logs, "Payment audit log retrieved"));
    }

    // GET /api/admin/branding
    // Returns current school branding
    @GetMapping("/branding")
    public ResponseEntity<ApiResponse<SchoolBrandingResponse>> getBranding() {
        Long schoolId = securityUtil.getCurrentSchoolId();
        SchoolBrandingResponse response = schoolService.getSchoolBranding(schoolId);
        return ResponseEntity.ok(ApiResponse.success(response, "School branding retrieved successfully"));
    }

    // PUT /api/admin/branding
    // Updates school name, address, phone, tagline, primaryColor
    @PutMapping("/branding")
    public ResponseEntity<ApiResponse<SchoolBrandingResponse>> updateBranding(
            @RequestBody SchoolBrandingRequest request) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        securityUtil.checkSchoolSubscription(schoolId);
        String actorPhone = securityUtil.getCurrentPhone();
        SchoolBrandingResponse response = schoolService.updateSchoolBranding(schoolId, request, actorPhone);
        return ResponseEntity.ok(ApiResponse.success(response, "School branding updated successfully"));
    }

    // POST /api/admin/branding/logo
    // Uploads school logo
    @PostMapping(value = "/branding/logo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<SchoolBrandingResponse>> uploadLogo(
            @RequestParam("logo") MultipartFile logo) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        securityUtil.checkSchoolSubscription(schoolId);
        String actorPhone = securityUtil.getCurrentPhone();
        SchoolBrandingResponse response = schoolService.uploadSchoolLogo(schoolId, logo, actorPhone);
        return ResponseEntity.ok(ApiResponse.success(response, "Logo uploaded successfully"));
    }

    // DELETE /api/admin/branding/logo
    // Removes school logo
    @DeleteMapping("/branding/logo")
    public ResponseEntity<ApiResponse<SchoolBrandingResponse>> deleteLogo() {
        Long schoolId = securityUtil.getCurrentSchoolId();
        securityUtil.checkSchoolSubscription(schoolId);
        String actorPhone = securityUtil.getCurrentPhone();
        SchoolBrandingResponse response = schoolService.deleteSchoolLogo(schoolId, actorPhone);
        return ResponseEntity.ok(ApiResponse.success(response, "Logo deleted successfully"));
    }

    // ── Payment Settings ─────────────────────────────────────────────────────────

    @GetMapping("/settings/payments")
    public ResponseEntity<ApiResponse<com.schoolpay.dto.PaymentSettingsDto>> getPaymentSettings() {
        Long schoolId = securityUtil.getCurrentSchoolId();
        return ResponseEntity.ok(ApiResponse.success(chargeAdminService.getPaymentSettings(schoolId), "Payment settings retrieved"));
    }

    @PutMapping("/settings/payments")
    public ResponseEntity<ApiResponse<com.schoolpay.dto.PaymentSettingsDto>> updatePaymentSettings(
            @Valid @RequestBody com.schoolpay.dto.PaymentSettingsDto dto) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        Long adminId = securityUtil.getCurrentAdminId();
        com.schoolpay.dto.PaymentSettingsDto updated = chargeAdminService.updatePaymentSettings(schoolId, adminId, dto);
        return ResponseEntity.ok(ApiResponse.success(updated, "Payment settings updated successfully"));
    }

    // ── Student Discounts ────────────────────────────────────────────────────────

    @GetMapping("/students/{id}/discounts")
    public ResponseEntity<ApiResponse<List<com.schoolpay.dto.StudentDiscountResponse>>> getStudentDiscounts(
            @PathVariable("id") Long studentId) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        List<com.schoolpay.dto.StudentDiscountResponse> discounts = chargeAdminService.getStudentDiscounts(schoolId, studentId);
        return ResponseEntity.ok(ApiResponse.success(discounts, "Student discounts retrieved successfully"));
    }

    @PostMapping("/students/{id}/discounts")
    public ResponseEntity<ApiResponse<com.schoolpay.dto.StudentDiscountResponse>> addStudentDiscount(
            @PathVariable("id") Long studentId,
            @Valid @RequestBody com.schoolpay.dto.StudentDiscountRequest req) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        Long adminId = securityUtil.getCurrentAdminId();
        com.schoolpay.dto.StudentDiscountResponse response = chargeAdminService.addStudentDiscount(schoolId, studentId, adminId, req);
        return ResponseEntity.ok(ApiResponse.success(response, "Student discount added successfully"));
    }

    @PutMapping("/students/{id}/discounts/{discountId}/end")
    public ResponseEntity<ApiResponse<com.schoolpay.dto.StudentDiscountResponse>> endStudentDiscount(
            @PathVariable("id") Long studentId,
            @PathVariable("discountId") Long discountId) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        Long adminId = securityUtil.getCurrentAdminId();
        com.schoolpay.dto.StudentDiscountResponse response = chargeAdminService.endStudentDiscount(schoolId, studentId, discountId, adminId);
        return ResponseEntity.ok(ApiResponse.success(response, "Student discount ended successfully"));
    }

    @PutMapping("/students/{id}/sibling-exclusion")
    public ResponseEntity<ApiResponse<Void>> updateSiblingExclusion(
            @PathVariable("id") Long studentId,
            @Valid @RequestBody com.schoolpay.dto.SiblingExclusionRequest req) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        Long adminId = securityUtil.getCurrentAdminId();
        chargeAdminService.updateSiblingExclusion(schoolId, studentId, adminId, Boolean.TRUE.equals(req.getExcludeFromSiblingDiscount()));
        return ResponseEntity.ok(ApiResponse.success(null, "Sibling exclusion updated successfully"));
    }

    // ── Manual Charge Adjustments ────────────────────────────────────────────────

    @PostMapping("/charges/{id}/adjustments")
    public ResponseEntity<ApiResponse<com.schoolpay.model.StudentCharge>> applyManualAdjustment(
            @PathVariable("id") Long chargeId,
            @Valid @RequestBody com.schoolpay.dto.ManualAdjustmentRequest req) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        Long adminId = securityUtil.getCurrentAdminId();
        com.schoolpay.model.StudentCharge charge = chargeAdminService.applyManualAdjustment(schoolId, chargeId, adminId, req);
        return ResponseEntity.ok(ApiResponse.success(charge, "Adjustment applied successfully"));
    }

    // ── Recalculation Preview & Apply ────────────────────────────────────────────

    @PostMapping("/charges/recalculate/preview")
    public ResponseEntity<ApiResponse<com.schoolpay.dto.RecalculatePreviewResponse>> previewRecalculate(
            @RequestParam("month") Integer month,
            @RequestParam("year") Integer year) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        com.schoolpay.dto.RecalculatePreviewResponse preview = chargeAdminService.previewRecalculate(schoolId, month, year);
        return ResponseEntity.ok(ApiResponse.success(preview, "Recalculation preview generated successfully"));
    }

    @PostMapping("/charges/recalculate/apply")
    public ResponseEntity<ApiResponse<com.schoolpay.dto.RecalculatePreviewResponse>> applyRecalculate(
            @Valid @RequestBody com.schoolpay.dto.RecalculateApplyRequest req) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        Long adminId = securityUtil.getCurrentAdminId();
        com.schoolpay.dto.RecalculatePreviewResponse applied = chargeAdminService.applyRecalculate(schoolId, adminId, req);
        return ResponseEntity.ok(ApiResponse.success(applied, "Recalculation applied successfully"));
    }

    // ── Due Dates & Late Fees ────────────────────────────────────────────────────

    @PostMapping("/charges/due-dates/preview")
    public ResponseEntity<ApiResponse<com.schoolpay.service.ChargeService.DueDatesPreviewResponse>> previewDueDates() {
        Long schoolId = securityUtil.getCurrentSchoolId();
        var preview = chargeService.previewSetDueDates(schoolId);
        return ResponseEntity.ok(ApiResponse.success(preview, "Due dates preview generated successfully"));
    }

    @PostMapping("/charges/due-dates/apply")
    public ResponseEntity<ApiResponse<Integer>> applyDueDates(
            @Valid @RequestBody com.schoolpay.dto.ApplyDueDatesRequest req) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        int count = chargeService.applySetDueDates(schoolId, req.getExpectedCount());
        return ResponseEntity.ok(ApiResponse.success(count, "Due dates applied successfully to " + count + " charges"));
    }

    @PostMapping("/charges/{id}/late-fee/waive")
    public ResponseEntity<ApiResponse<com.schoolpay.model.StudentCharge>> waiveLateFee(
            @PathVariable("id") Long chargeId,
            @Valid @RequestBody com.schoolpay.dto.WaiveLateFeeRequest req) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        Long adminId = securityUtil.getCurrentAdminId();
        var charge = lateFeeService.waiveLateFee(chargeId, schoolId, adminId, req.getReason());
        return ResponseEntity.ok(ApiResponse.success(charge, "Late fee waived successfully"));
    }

    @PutMapping("/fee-settings/payer")
    public ResponseEntity<ApiResponse<com.schoolpay.dto.SchoolFeeSettingsDto>> choosePayer(
            @Valid @RequestBody com.schoolpay.dto.FeePayerRequest request) {
        return ResponseEntity.ok(ApiResponse.success(platformFeeLedgerService.choosePayer(
                securityUtil.getCurrentSchoolId(), securityUtil.getCurrentAdminId(),
                securityUtil.getCurrentPhone(), request), "Fee payer updated"));
    }


    @GetMapping("/fee-settings")
    public ResponseEntity<ApiResponse<com.schoolpay.dto.SchoolFeeSettingsDto>> getSchoolFeeSettings() {
        Long schoolId = securityUtil.getCurrentSchoolId();
        var settings = platformFeeLedgerService.getSchoolFeeSettings(schoolId);
        return ResponseEntity.ok(ApiResponse.success(settings, "School fee settings retrieved successfully"));
    }

    @GetMapping("/reports/fee-statement")
    public ResponseEntity<ApiResponse<List<com.schoolpay.model.PlatformFeeLedger>>> getFeeStatement(
            @RequestParam(value = "month", required = false) Integer month,
            @RequestParam(value = "year", required = false) Integer year) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        var statement = platformFeeLedgerService.getSchoolMonthlyLedger(schoolId, month, year);
        return ResponseEntity.ok(ApiResponse.success(statement, "Fee statement retrieved successfully"));
    }

    @GetMapping("/reports/fee-statement/export")
    public ResponseEntity<byte[]> exportFeeStatement(
            @RequestParam(value = "month", required = false) Integer month,
            @RequestParam(value = "year", required = false) Integer year,
            @RequestParam(defaultValue = "xlsx") String format) {
        // Multi-tenant rule: schoolId query parameter is ignored entirely; always resolve from JWT
        Long currentSchoolId = securityUtil.getCurrentSchoolId();
        int targetMonth = month != null ? month : com.schoolpay.fee.DueDateCalculator.getTodayInAddis().getMonthValue();
        int targetYear = year != null ? year : com.schoolpay.fee.DueDateCalculator.getTodayInAddis().getYear();

        byte[] bytes = reportService.generateFeeStatementReport(currentSchoolId, targetMonth, targetYear, format);
        String ext = "pdf".equalsIgnoreCase(format) ? "pdf" : "xlsx";
        String mediaType = "pdf".equalsIgnoreCase(format) ? "application/pdf"
                : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        String filename = String.format("SchoolPay-Fee-Statement-%d-%d.%s", targetMonth, targetYear, ext);

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .header(HttpHeaders.CONTENT_TYPE, mediaType)
                .body(bytes);
    }
}
