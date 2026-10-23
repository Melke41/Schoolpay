package com.schoolpay.exception;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;

@ResponseStatus(HttpStatus.CONFLICT)
public class IllegalPaymentStateException extends RuntimeException {

    public IllegalPaymentStateException(String message) {
        super(message);
    }

    public IllegalPaymentStateException(String fromStatus, String toStatus) {
        super(String.format("Illegal payment status transition from %s to %s", fromStatus, toStatus));
    }
}
