package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class NotificationPreferenceResponse {
    // Admin fields
    private Boolean notifyPaymentReceived;
    private Boolean notifyStudentAdded;
    private Boolean notifyReminderSent;
    private Boolean notifySubscriptionExpiring;

    // Parent fields
    private Boolean smsPaymentConfirmation;
    private Boolean smsPaymentReminder;
    private Boolean smsGeneralUpdates;
}
