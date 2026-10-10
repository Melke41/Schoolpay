package com.schoolpay.controller;

import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.NotificationResponse;
import com.schoolpay.service.NotificationCenterService;
import com.schoolpay.util.SecurityUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin/notifications")
@PreAuthorize("hasAnyRole('SCHOOL_ADMIN','SUPER_ADMIN')")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationCenterService notificationCenterService;
    private final SecurityUtil securityUtil;

    @GetMapping
    public ResponseEntity<ApiResponse<List<NotificationResponse>>> getNotifications() {
        Long schoolId = securityUtil.getCurrentSchoolId();
        List<NotificationResponse> notifications = notificationCenterService.getNotifications(schoolId);
        return ResponseEntity.ok(ApiResponse.success(notifications, "Notifications retrieved"));
    }

    @GetMapping("/unread-count")
    public ResponseEntity<ApiResponse<Long>> getUnreadCount() {
        Long schoolId = securityUtil.getCurrentSchoolId();
        Long count = notificationCenterService.getUnreadCount(schoolId);
        return ResponseEntity.ok(ApiResponse.success(count, "Unread count retrieved"));
    }

    @PutMapping("/mark-all-read")
    public ResponseEntity<ApiResponse<Void>> markAllAsRead() {
        Long schoolId = securityUtil.getCurrentSchoolId();
        notificationCenterService.markAllAsRead(schoolId);
        return ResponseEntity.ok(ApiResponse.success(null, "All notifications marked as read"));
    }

    @PutMapping("/{id}/read")
    public ResponseEntity<ApiResponse<Void>> markAsRead(@PathVariable Long id) {
        Long schoolId = securityUtil.getCurrentSchoolId();
        notificationCenterService.markAsRead(id, schoolId);
        return ResponseEntity.ok(ApiResponse.success(null, "Notification marked as read"));
    }
}
