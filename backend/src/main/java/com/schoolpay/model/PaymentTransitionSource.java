package com.schoolpay.model;

public enum PaymentTransitionSource {
    WEBHOOK,
    ADMIN,
    ADMIN_REVIEW,
    SCHEDULER,
    RECONCILIATION,
    SYSTEM
}
