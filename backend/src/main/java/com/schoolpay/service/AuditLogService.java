package com.schoolpay.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.schoolpay.dto.AuditLogResponse;
import com.schoolpay.dto.PagedResponse;
import com.schoolpay.model.AuditLog;
import com.schoolpay.repository.AuditLogRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.stream.Collectors;

@Service
@Slf4j
public class AuditLogService {

    @Autowired
    private AuditLogRepository auditLogRepository;

    @Autowired(required = false)
    private ObjectMapper objectMapper;

    // Core audit method
    @Async
    public void log(
            String actorPhone,
            String actorRole,
            Long actorId,
            Long schoolId,
            String action,
            String resourceType,
            Long resourceId,
            Object beforeState,
            Object afterState,
            String ipAddress,
            String description,
            boolean success,
            String errorMessage) {

        try {
            AuditLog entry = new AuditLog();
            entry.setActorPhone(actorPhone);
            entry.setActorRole(actorRole);
            entry.setActorId(actorId);
            entry.setSchoolId(schoolId);
            entry.setAction(action);
            entry.setResourceType(resourceType);
            entry.setResourceId(resourceId);
            entry.setIpAddress(ipAddress);
            // Trim description if too long
            if (description != null && description.length() > 500) {
                description = description.substring(0, 497) + "...";
            }

            // Trim error message if too long
            if (errorMessage != null && errorMessage.length() > 500) {
                errorMessage = errorMessage.substring(0, 497) + "...";
            }

            entry.setDescription(description);
            entry.setSuccess(success);
            entry.setErrorMessage(errorMessage);

            // Serialize states to JSON
            String beforeStateJson = null;
            if (beforeState != null) {
                if (objectMapper != null) {
                    beforeStateJson = objectMapper.writeValueAsString(beforeState);
                } else {
                    beforeStateJson = beforeState.toString();
                }
            }
            if (beforeStateJson != null && beforeStateJson.length() > 1000) {
                log.warn("beforeState too large for action {}: {} chars. Truncating.",
                        action, beforeStateJson.length());
                beforeStateJson = beforeStateJson.substring(0, 996) + "...}";
            }
            entry.setBeforeState(beforeStateJson);

            String afterStateJson = null;
            if (afterState != null) {
                if (objectMapper != null) {
                    afterStateJson = objectMapper.writeValueAsString(afterState);
                } else {
                    afterStateJson = afterState.toString();
                }
            }
            if (afterStateJson != null && afterStateJson.length() > 1000) {
                log.warn("afterState too large for action {}: {} chars. Truncating.",
                        action, afterStateJson.length());
                afterStateJson = afterStateJson.substring(0, 996) + "...}";
            }
            entry.setAfterState(afterStateJson);

            auditLogRepository.save(entry);

        } catch (Exception e) {
            // Audit logging must NEVER break the main flow
            log.error("Failed to write audit log for action {}: {}", action, e.getMessage());
        }
    }

    // Convenience methods
    public void logPayment(String phone, String role,
            Long adminId, Long schoolId, 
            Long paymentId, String description,
            String ip) {
        log(phone, role, adminId, schoolId,
            "PAYMENT_RECORDED", "PAYMENT", paymentId,
            null, null, ip, description, true, null);
    }

    public void logStudentAction(String phone, 
            String role, Long adminId, Long schoolId,
            String action, Long studentId,
            Object before, Object after, String ip) {
        log(phone, role, adminId, schoolId,
            action, "STUDENT", studentId,
            before, after, ip, 
            action + " for student " + studentId,
            true, null);
    }

    public void logAuthEvent(String phone, String role,
            Long userId, String action, String ip,
            boolean success, String error) {
        log(phone, role, userId, null,
            action, "AUTH", null,
            null, null, ip,
            action + " for " + phone,
            success, error);
    }

    public void logAdminAction(String phone, String role,
            Long actorId, Long schoolId, String action,
            String resourceType, Long resourceId,
            Object before, Object after, String ip) {
        log(phone, role, actorId, schoolId,
            action, resourceType, resourceId,
            before, after, ip, action, true, null);
    }

    // Query methods
    public PagedResponse<AuditLogResponse> getSchoolAuditLogs(
            Long schoolId,
            int page,
            int size) {

        Pageable pageable = PageRequest.of(page, size);

        Page<AuditLog> logPage = auditLogRepository
            .findBySchoolIdOrderByLoggedAtDesc(
                schoolId, pageable);

        Page<AuditLogResponse> responsePage = 
            logPage.map(this::toResponse);

        return PagedResponse.from(responsePage);
    }

    public List<AuditLogResponse> getSchoolAuditLogs(
            Long schoolId) {
        return auditLogRepository
            .findTop50BySchoolIdOrderByLoggedAtDesc(schoolId)
            .stream()
            .map(this::toResponse)
            .collect(Collectors.toList());
    }

    public PagedResponse<AuditLogResponse> getAllAuditLogs(int page, int size) {
        Pageable pageable = PageRequest.of(page, size);

        Page<AuditLog> logPage = auditLogRepository
            .findAllByOrderByLoggedAtDesc(pageable);

        Page<AuditLogResponse> responsePage = 
            logPage.map(this::toResponse);

        return PagedResponse.from(responsePage);
    }

    public List<AuditLogResponse> getAllAuditLogs() {
        return auditLogRepository
            .findTop100ByOrderByLoggedAtDesc()
            .stream()
            .map(this::toResponse)
            .collect(Collectors.toList());
    }

    public List<AuditLogResponse> getResourceHistory(
            String resourceType, Long resourceId) {
        return auditLogRepository
            .findByResourceTypeAndResourceId(
                resourceType, resourceId)
            .stream()
            .map(this::toResponse)
            .collect(Collectors.toList());
    }

    public List<AuditLogResponse> getResourceHistory(
            String resourceType, Long resourceId, Long schoolId) {
        if (schoolId == null) {
            return getResourceHistory(resourceType, resourceId);
        }
        return auditLogRepository
            .findByResourceTypeAndResourceIdAndSchoolId(
                resourceType, resourceId, schoolId)
            .stream()
            .map(this::toResponse)
            .collect(Collectors.toList());
    }

    private AuditLogResponse toResponse(AuditLog log) {
        AuditLogResponse r = new AuditLogResponse();
        r.setId(log.getId());
        r.setActorPhone(log.getActorPhone());
        r.setActorRole(log.getActorRole());
        r.setSchoolId(log.getSchoolId());
        r.setAction(log.getAction());
        r.setResourceType(log.getResourceType());
        r.setResourceId(log.getResourceId());
        r.setDescription(log.getDescription());
        r.setIpAddress(log.getIpAddress());
        r.setSuccess(log.getSuccess());
        r.setErrorMessage(log.getErrorMessage());
        r.setBeforeState(log.getBeforeState());
        r.setAfterState(log.getAfterState());
        r.setLoggedAt(log.getLoggedAt());
        r.setTimeAgo(getTimeAgo(log.getLoggedAt()));
        return r;
    }

    private String getTimeAgo(LocalDateTime loggedAt) {
        if (loggedAt == null) return "Just now";
        long minutes = ChronoUnit.MINUTES.between(
            loggedAt, LocalDateTime.now());
        if (minutes < 1) return "Just now";
        if (minutes < 60) return minutes + "m ago";
        long hours = ChronoUnit.HOURS.between(
            loggedAt, LocalDateTime.now());
        if (hours < 24) return hours + "h ago";
        long days = ChronoUnit.DAYS.between(
            loggedAt, LocalDateTime.now());
        return days + "d ago";
    }
}
