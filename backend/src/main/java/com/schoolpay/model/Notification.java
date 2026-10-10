package com.schoolpay.model;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "notifications")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Notification extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "school_id")
    private School school;

    @Column(name = "type", nullable = false)
    private String type;
    // Types: PAYMENT_RECEIVED, REMINDER_SENT, 
    //        STUDENT_ADDED, FEE_CONFIGURED,
    //        SUBSCRIPTION_EXPIRING

    @Column(name = "title", nullable = false)
    private String title;

    @Column(name = "message", nullable = false, length = 500)
    private String message;

    @Builder.Default
    @Column(name = "is_read")
    private Boolean isRead = false;

    @Column(name = "reference_id")
    private Long referenceId; // paymentId, studentId, etc.

    @Column(name = "reference_type")
    private String referenceType; // "PAYMENT", "STUDENT", etc.
}
