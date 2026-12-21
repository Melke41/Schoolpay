package com.schoolpay.service;

import com.schoolpay.dto.InitiatePaymentRequest;
import com.schoolpay.exception.IllegalPaymentStateException;
import java.math.BigDecimal;

/** The server calculates amounts. Client values only record what the parent accepted. */
final class CheckoutConsent {
    private CheckoutConsent() {}

    static void requireMatch(InitiatePaymentRequest request, BigDecimal principal, BigDecimal gross) {
        if (principal == null || gross == null || principal.signum() <= 0 || gross.signum() <= 0
                || request.getExpectedPrincipalAmount() == null || request.getExpectedGrossAmount() == null
                || principal.compareTo(request.getExpectedPrincipalAmount()) != 0
                || gross.compareTo(request.getExpectedGrossAmount()) != 0) {
            throw new IllegalPaymentStateException("Payment amounts changed. Review the updated total before paying.");
        }
    }

    static IllegalPaymentStateException pendingConflict() {
        return new IllegalPaymentStateException(
                "A payment is already pending. Check payment history before starting another payment.");
    }
}
