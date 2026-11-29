package com.schoolpay.service;

import com.schoolpay.dto.NotificationResponse;
import com.schoolpay.model.Notification;
import com.schoolpay.model.School;
import com.schoolpay.repository.NotificationRepository;
import com.schoolpay.repository.SchoolRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Collections;
import java.util.List;
import java.util.stream.Collectors;

import com.schoolpay.model.Admin;
import com.schoolpay.repository.AdminRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

@Service
@Slf4j
public class NotificationCenterService {

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired(required = false)
    private AdminRepository adminRepository;

    @Autowired(required = false)
    private NotificationPreferenceService preferenceService;

    @CacheEvict(value = "notification-count", key = "#schoolId")
    public void createNotification(
            Long schoolId,
            String type,
            String title,
            String message,
            Long referenceId,
            String referenceType) {
        try {
            if (schoolId == null) return;
            School school = schoolRepository.findById(schoolId).orElse(null);
            if (school == null) return;

            // Check if school admins opted out of this notification type
            if (adminRepository != null && preferenceService != null) {
                List<Admin> admins = adminRepository.findBySchoolId(schoolId);
                if (!admins.isEmpty()) {
                    boolean anyWants = admins.stream()
                            .anyMatch(a -> preferenceService.shouldNotifyAdmin(a.getId(), type));
                    if (!anyWants) {
                        log.info("Notification [{}] skipped — admin has opted out", type);
                        return;
                    }
                }
            }

            Notification notification = Notification.builder()
                    .school(school)
                    .type(type)
                    .title(title)
                    .message(message)
                    .isRead(false)
                    .referenceId(referenceId)
                    .referenceType(referenceType)
                    .build();

            notificationRepository.save(notification);
        } catch (Exception e) {
            log.error("Failed to create in-app notification: {}", e.getMessage());
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void createSuperAdminNotification(
            String type,
            String title,
            String message,
            Long referenceId,
            String referenceType) {
        try {
            Notification notification = Notification.builder()
                    .school(null)
                    .type(type)
                    .title(title)
                    .message(message)
                    .isRead(false)
                    .referenceId(referenceId)
                    .referenceType(referenceType)
                    .build();

            notificationRepository.save(notification);
        } catch (Exception e) {
            log.error("Failed to create super admin notification: {}", e.getMessage());
        }
    }

    public List<NotificationResponse> getNotifications(Long schoolId) {
        if (schoolId == null) return Collections.emptyList();
        return notificationRepository
                .findTop20BySchoolIdOrderByCreatedAtDesc(schoolId)
                .stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Cacheable(value = "notification-count", key = "#schoolId")
    public Long getUnreadCount(Long schoolId) {
        if (schoolId == null) return 0L;
        return notificationRepository.countBySchoolIdAndIsReadFalse(schoolId);
    }

    @CacheEvict(value = "notification-count", key = "#schoolId")
    @Transactional
    public void markAllAsRead(Long schoolId) {
        if (schoolId == null) return;
        List<Notification> unread = notificationRepository.findBySchoolIdAndIsReadFalse(schoolId);
        if (!unread.isEmpty()) {
            unread.forEach(n -> n.setIsRead(true));
            notificationRepository.saveAll(unread);
        }
    }

    @CacheEvict(value = "notification-count", key = "#schoolId")
    @Transactional
    public void markAsRead(Long notificationId, Long schoolId) {
        if (notificationId == null || schoolId == null) {
            throw new com.schoolpay.exception.ResourceNotFoundException("Notification not found");
        }
        Notification n = notificationRepository.findByIdAndSchoolId(notificationId, schoolId)
                .orElseThrow(() -> new com.schoolpay.exception.ResourceNotFoundException("Notification not found"));
        n.setIsRead(true);
        notificationRepository.save(n);
    }

    private NotificationResponse toResponse(Notification n) {
        return NotificationResponse.builder()
                .id(n.getId())
                .type(n.getType())
                .title(n.getTitle())
                .message(n.getMessage())
                .isRead(n.getIsRead())
                .referenceId(n.getReferenceId())
                .referenceType(n.getReferenceType())
                .createdAt(n.getCreatedAt())
                .timeAgo(getTimeAgo(n.getCreatedAt()))
                .build();
    }

    private String getTimeAgo(LocalDateTime createdAt) {
        if (createdAt == null) return "Just now";
        LocalDateTime now = LocalDateTime.now();
        long minutes = ChronoUnit.MINUTES.between(createdAt, now);
        if (minutes < 1) return "Just now";
        if (minutes < 60) return minutes + " minutes ago";

        long hours = ChronoUnit.HOURS.between(createdAt, now);
        if (hours < 24) return hours + " hour" + (hours == 1 ? "" : "s") + " ago";

        long days = ChronoUnit.DAYS.between(createdAt, now);
        return days + " day" + (days == 1 ? "" : "s") + " ago";
    }
}
