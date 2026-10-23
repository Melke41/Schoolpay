package com.schoolpay.model;

public enum PaymentTransitionSource {
    WEBHOOK,
    ADMIN,
    SCHEDULER,
    RECONCILIATION,
    SYSTEM
}
