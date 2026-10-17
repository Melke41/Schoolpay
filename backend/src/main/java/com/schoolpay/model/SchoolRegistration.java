package com.schoolpay.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "school_registrations")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SchoolRegistration extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // School details
    @Column(name = "school_name", nullable = false)
    private String schoolName;

    @Column(name = "school_address")
    private String schoolAddress;

    @Column(name = "school_phone", nullable = false)
    private String schoolPhone;

    @Column(name = "school_type")
    private String schoolType; // PRIVATE, NGO, GOVERNMENT

    @Column(name = "student_count")
    private Integer estimatedStudentCount;

    @Column(name = "city")
    private String city;

    @Column(name = "region")
    private String region;

    // Contact person (will become school admin)
    @Column(name = "contact_name", nullable = false)
    private String contactName;

    @Column(name = "contact_phone", nullable = false)
    private String contactPhone;

    @Column(name = "contact_email")
    private String contactEmail;

    @Column(name = "contact_role")
    private String contactRole; // Director, Accountant, etc.

    // Registration status
    @Column(name = "status", nullable = false)
    private String status; // PENDING, APPROVED, REJECTED, TRIAL_STARTED

    @Column(name = "rejection_reason")
    private String rejectionReason;

    @Column(name = "approved_at")
    private LocalDateTime approvedAt;

    @Column(name = "approved_by_phone")
    private String approvedByPhone;

    // Auto-created school ID after approval
    @Column(name = "created_school_id")
    private Long createdSchoolId;
}
