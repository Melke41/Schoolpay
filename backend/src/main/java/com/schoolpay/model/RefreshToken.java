package com.schoolpay.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "refresh_tokens")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RefreshToken extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private java.util.UUID sessionKey;
    private java.time.Instant sessionStarted;
    private java.time.Instant lastActivity;
    private boolean factorVerified;
    private String device;
    private String staffProfile;

    @Transient
    private String issuedValue;

    @Column(name = "token", nullable = false, unique = true)
    private String token;

    @Column(name = "user_phone", nullable = false)
    private String userPhone;

    @Column(name = "user_role", nullable = false)
    private String userRole;

    @Column(name = "school_id")
    private Long schoolId;

    @Column(name = "user_id")
    private Long userId;

    @Column(name = "expires_at", nullable = false)
    private LocalDateTime expiresAt;

    @Builder.Default
    @Column(name = "is_revoked")
    private Boolean isRevoked = false;

    @Column(name = "replaced_by_token")
    private String replacedByToken; // for rotation tracking
}
