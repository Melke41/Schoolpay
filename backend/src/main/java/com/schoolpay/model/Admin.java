package com.schoolpay.model;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "admins")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Admin extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "school_id")
    private School school;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false, unique = true)
    private String phone;

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;
    private java.time.Instant temporaryPasswordExpires;

    @Builder.Default
    @Column(name = "staff_profile",nullable=false)
    private String staffProfile = "DIRECTOR";

    @Column(nullable = false)
    private String role; // values: "SUPER_ADMIN", "SCHOOL_ADMIN"

    @Builder.Default
    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;
}
