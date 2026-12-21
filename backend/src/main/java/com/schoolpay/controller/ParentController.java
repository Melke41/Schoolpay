package com.schoolpay.controller;

import com.schoolpay.dto.*;
import com.schoolpay.service.ParentService;
import com.schoolpay.service.ReceiptService;
import com.schoolpay.util.SecurityUtil;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/parent")
@RequiredArgsConstructor
public class ParentController {

    private final ParentService parentService;
    private final ReceiptService receiptService;
    private final SecurityUtil securityUtil;

    @GetMapping("/dashboard")
    public ResponseEntity<ApiResponse<ParentDashboardResponse>> getParentDashboard() {
        Long parentId = securityUtil.getCurrentParentId();
        ParentDashboardResponse dashboard = parentService.getParentDashboard(parentId);
        return ResponseEntity.ok(ApiResponse.success(dashboard, "Dashboard retrieved successfully"));
    }

    @GetMapping("/students/{studentId}/fee-status")
    public ResponseEntity<ApiResponse<StudentFeeStatusResponse>> getStudentFeeStatus(@PathVariable Long studentId) {
        Long parentId = securityUtil.getCurrentParentId();
        StudentFeeStatusResponse feeStatus = parentService.getStudentFeeStatus(studentId, parentId);
        return ResponseEntity.ok(ApiResponse.success(feeStatus, "Student fee status retrieved successfully"));
    }

    @GetMapping("/students/{studentId}/payments")
    public ResponseEntity<ApiResponse<List<PaymentResponse>>> getStudentPaymentHistory(@PathVariable Long studentId) {
        Long parentId = securityUtil.getCurrentParentId();
        List<PaymentResponse> payments = parentService.getStudentPaymentHistory(studentId, parentId);
        return ResponseEntity.ok(ApiResponse.success(payments, "Student payment history retrieved successfully"));
    }

    @GetMapping("/profile")
    public ResponseEntity<ApiResponse<ParentProfileResponse>> getProfile() {
        Long parentId = securityUtil.getCurrentParentId();
        ParentProfileResponse profile = parentService.getParentProfile(parentId);
        return ResponseEntity.ok(ApiResponse.success(profile, "Profile retrieved successfully"));
    }

    @PutMapping("/profile/name")
    public ResponseEntity<ApiResponse<ParentProfileResponse>> updateName(@Valid @RequestBody UpdateProfileRequest request) {
        Long parentId = securityUtil.getCurrentParentId();
        ParentProfileResponse profile = parentService.updateParentName(parentId, request.getName());
        return ResponseEntity.ok(ApiResponse.success(profile, "Name updated successfully"));
    }

    @PutMapping("/profile/pin")
    public ResponseEntity<ApiResponse<Void>> changePin(@Valid @RequestBody ChangePinRequest request) {
        Long parentId = securityUtil.getCurrentParentId();
        parentService.changeParentPin(parentId, request);
        return ResponseEntity.ok(ApiResponse.success(null, "PIN changed successfully"));
    }

    @GetMapping("/payments/history")
    public ResponseEntity<ApiResponse<PagedResponse<PaymentResponse>>>
            getPaymentHistory(
                @RequestParam(defaultValue = "0") int page,
                @RequestParam(defaultValue = "20") int size,
                @RequestParam(required = false) Long studentId,
                @RequestParam(required = false) Integer month,
                @RequestParam(required = false) Integer year,
                @RequestParam(defaultValue = "false") boolean includePending) {

        Long parentId = securityUtil.getCurrentParentId();
        PagedResponse<PaymentResponse> response = parentService.getPaymentHistory(
                parentId, page, Math.min(size, 50), studentId, month, year, includePending);

        return ResponseEntity.ok(ApiResponse.success(
            response, "Payment history retrieved"));
    }

    @GetMapping("/payments")
    public ResponseEntity<ApiResponse<List<PaymentResponse>>> getAllPayments(@RequestParam(required = false) Long studentId) {
        Long parentId = securityUtil.getCurrentParentId();
        List<PaymentResponse> payments = parentService.getAllParentPayments(parentId, studentId);
        return ResponseEntity.ok(ApiResponse.success(payments, "Payments retrieved successfully"));
    }

    @GetMapping("/payments/yearly-summary")
    public ResponseEntity<ApiResponse<List<MonthlyTrendItem>>> getYearlySummary(@RequestParam Integer year) {
        Long parentId = securityUtil.getCurrentParentId();
        List<MonthlyTrendItem> summary = parentService.getYearlySummary(parentId, year);
        return ResponseEntity.ok(ApiResponse.success(summary, "Yearly summary retrieved"));
    }

    @GetMapping("/payments/search")
    public ResponseEntity<ApiResponse<List<PaymentResponse>>> searchPayments(@RequestParam String query) {
        Long parentId = securityUtil.getCurrentParentId();
        List<PaymentResponse> results = parentService.searchPayments(parentId, query);
        return ResponseEntity.ok(ApiResponse.success(results, "Search results retrieved"));
    }

    @GetMapping("/payments/{paymentId}/details")
    public ResponseEntity<ApiResponse<PaymentResponse>> getPaymentDetails(@PathVariable Long paymentId) {
        Long parentId = securityUtil.getCurrentParentId();
        PaymentResponse payment = parentService.getPaymentDetails(paymentId, parentId);
        return ResponseEntity.ok(ApiResponse.success(payment, "Payment details retrieved"));
    }

    @GetMapping("/payments/{paymentId}/receipt")
    public ResponseEntity<byte[]> downloadReceipt(@PathVariable Long paymentId) {
        Long parentId = securityUtil.getCurrentParentId();
        byte[] pdf = receiptService.generateReceiptForParent(paymentId, parentId);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=SchoolPay-Receipt-" + paymentId + ".pdf")
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdf);
    }
}
