package com.schoolpay.controller;

import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.MonthlyRevenueItem;
import com.schoolpay.dto.SubscriptionResponse;
import com.schoolpay.dto.SubscriptionSummary;
import com.schoolpay.service.SubscriptionInvoiceService;
import com.schoolpay.service.SubscriptionService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/superadmin/subscriptions")
@PreAuthorize("hasRole('SUPER_ADMIN')")
@com.schoolpay.annotation.CrossTenantAccess(reason = "SUPER_ADMIN platform-level subscription management")
public class SubscriptionController {

    @Autowired
    private SubscriptionService subscriptionService;

    @Autowired
    private SubscriptionInvoiceService subscriptionInvoiceService;

    @GetMapping("/summary")
    public ResponseEntity<ApiResponse<SubscriptionSummary>> getSubscriptionSummary() {
        SubscriptionSummary summary = subscriptionService.getSubscriptionSummary();
        return ResponseEntity.ok(ApiResponse.success(summary, "Subscription summary retrieved successfully"));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<SubscriptionResponse>>> getAllSubscriptions(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) Integer year) {
        List<SubscriptionResponse> subscriptions = subscriptionService.getAllSubscriptions(status, month, year);
        return ResponseEntity.ok(ApiResponse.success(subscriptions, "Subscriptions retrieved successfully"));
    }

    @GetMapping("/school/{schoolId}")
    public ResponseEntity<ApiResponse<List<SubscriptionResponse>>> getSchoolSubscriptions(
            @PathVariable Long schoolId) {
        List<SubscriptionResponse> subscriptions = subscriptionService.getSchoolSubscriptions(schoolId);
        return ResponseEntity.ok(ApiResponse.success(subscriptions, "School subscriptions retrieved successfully"));
    }

    @PostMapping("/generate")
    public ResponseEntity<ApiResponse<Integer>> generateSubscriptions(
            @RequestBody(required = false) Map<String, Object> body) {
        LocalDate now = LocalDate.now();
        Integer month = now.getMonthValue();
        Integer year = now.getYear();
        BigDecimal amount = new BigDecimal("1500.00");

        if (body != null) {
            if (body.get("month") != null) {
                month = Integer.parseInt(body.get("month").toString());
            }
            if (body.get("year") != null) {
                year = Integer.parseInt(body.get("year").toString());
            }
            if (body.get("amount") != null) {
                amount = new BigDecimal(body.get("amount").toString());
            }
        }

        int count = subscriptionService.generateMonthlySubscriptionsForAllSchools(month, year, amount);
        return ResponseEntity.ok(ApiResponse.success(count, String.format("Generated %d subscriptions for %d/%d", count, month, year)));
    }

    @PutMapping("/{id}/mark-paid")
    public ResponseEntity<ApiResponse<SubscriptionResponse>> markSubscriptionPaid(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body) {
        String notes = body != null ? body.get("notes") : null;
        SubscriptionResponse response = subscriptionService.markSubscriptionPaid(id, notes);
        return ResponseEntity.ok(ApiResponse.success(response, "Subscription marked as PAID"));
    }

    @PutMapping("/{id}/mark-overdue")
    public ResponseEntity<ApiResponse<SubscriptionResponse>> markSubscriptionOverdue(
            @PathVariable Long id) {
        SubscriptionResponse response = subscriptionService.markSubscriptionOverdue(id);
        return ResponseEntity.ok(ApiResponse.success(response, "Subscription marked as OVERDUE"));
    }

    @GetMapping("/overdue")
    public ResponseEntity<ApiResponse<List<SubscriptionResponse>>> getOverdueSubscriptions() {
        List<SubscriptionResponse> subscriptions = subscriptionService.getOverdueSubscriptions();
        return ResponseEntity.ok(ApiResponse.success(subscriptions, "Overdue subscriptions retrieved successfully"));
    }

    @GetMapping("/analytics/revenue")
    public ResponseEntity<ApiResponse<List<MonthlyRevenueItem>>> getRevenueAnalytics(
            @RequestParam(required = false) Integer year) {
        int targetYear = year != null ? year : LocalDate.now().getYear();
        List<MonthlyRevenueItem> analytics = subscriptionService.getRevenueByMonth(targetYear);
        return ResponseEntity.ok(ApiResponse.success(
                analytics, "Revenue analytics retrieved"));
    }

    @GetMapping("/{id}/invoice")
    public ResponseEntity<byte[]> downloadInvoice(@PathVariable Long id) {
        byte[] pdfBytes = subscriptionInvoiceService.generateInvoice(id, null);
        String invoiceNumber = String.format("SP-INV-%06d", id);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"SchoolPay-Invoice-" + invoiceNumber + ".pdf\"")
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdfBytes);
    }
}
