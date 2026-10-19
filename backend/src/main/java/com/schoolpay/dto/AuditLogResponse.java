package com.schoolpay.dto;

import lombok.*;

import java.time.LocalDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AuditLogResponse {
    private Long id;
    private String actorPhone;
    private String actorRole;
    private Long schoolId;
    private String action;
    private String resourceType;
    private Long resourceId;
    private String description;
    private String ipAddress;
    private Boolean success;
    private String errorMessage;
    private String beforeState;
    private String afterState;
    private LocalDateTime loggedAt;
    private String timeAgo;
}
