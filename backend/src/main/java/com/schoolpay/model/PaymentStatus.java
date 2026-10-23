package com.schoolpay.model;

public enum PaymentStatus {
    PENDING,
    PAID,
    FAILED,
    EXPIRED,
    CANCELLED,
    REFUNDED;

    public boolean isTerminal() {
        return this == FAILED || this == EXPIRED || this == CANCELLED || this == REFUNDED;
    }
}
