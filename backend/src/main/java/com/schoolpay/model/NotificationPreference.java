package com.schoolpay.model;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "notification_preferences")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class NotificationPreference extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // Either admin or parent — one must be set
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "admin_id", nullable = true)
    private Admin admin;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_id", nullable = true)
    private Parent parent;

    // Admin preferences
    @Builder.Default
    @Column(name = "notify_payment_received")
    private Boolean notifyPaymentReceived = true;

    @Builder.Default
    @Column(name = "notify_student_added")
    private Boolean notifyStudentAdded = true;

    @Builder.Default
    @Column(name = "notify_reminder_sent")
    private Boolean notifyReminderSent = true;

    @Builder.Default
    @Column(name = "notify_subscription_expiring")
    private Boolean notifySubscriptionExpiring = true;

    // Parent preferences
    @Builder.Default
    @Column(name = "sms_payment_confirmation")
    private Boolean smsPaymentConfirmation = true;

    @Builder.Default
    @Column(name = "sms_payment_reminder")
    private Boolean smsPaymentReminder = true;

    @Builder.Default
    @Column(name = "sms_general_updates")
    private Boolean smsGeneralUpdates = true;
}
