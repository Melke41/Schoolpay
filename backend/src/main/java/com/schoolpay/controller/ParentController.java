package com.schoolpay.controller;

import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.ParentDashboardResponse;
import com.schoolpay.dto.PaymentResponse;
import com.schoolpay.dto.StudentFeeStatusResponse;
import com.schoolpay.service.ParentService;
import com.schoolpay.util.SecurityUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/parent")
@RequiredArgsConstructor
public class ParentController {

    private final ParentService parentService;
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
}
