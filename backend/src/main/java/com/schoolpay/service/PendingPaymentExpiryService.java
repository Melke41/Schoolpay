package com.schoolpay.service;

import com.schoolpay.gateway.GatewayRegistry;
import com.schoolpay.gateway.GatewayStatusResult;
import com.schoolpay.gateway.PaymentGatewayAdapter;
import com.schoolpay.model.Payment;
import com.schoolpay.model.PaymentStatus;
import com.schoolpay.model.PaymentTransitionSource;
import com.schoolpay.repository.PaymentRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
@com.schoolpay.annotation.CrossTenantAccess(reason = "System-wide automated pending payment expiry job")
public class PendingPaymentExpiryService {

    private final PaymentRepository paymentRepository;
    private final GatewayRegistry gatewayRegistry;
    private final PaymentStateMachine paymentStateMachine;
    private final AdvisoryLockService advisoryLockService;

    @Transactional
    public int expireStalePendingPayments() {
        boolean locked = advisoryLockService.tryLock(AdvisoryLockService.EXPIRY_JOB_LOCK_ID);
        if (!locked) {
            log.info("Pending payment expiry job already running on another node. Skipping.");
            return 0;
        }

        try {
            return expirePendingPaymentsOlderThan(LocalDateTime.now().minusMinutes(30));
        } finally {
            advisoryLockService.unlock(AdvisoryLockService.EXPIRY_JOB_LOCK_ID);
        }
    }

    @Transactional
    public int expirePendingPaymentsOlderThan(LocalDateTime cutoff) {
        int expiredCount = 0;
        List<Payment> stalePayments = paymentRepository.findAll().stream()
                .filter(p -> "PENDING".equalsIgnoreCase(p.getStatus()))
                .filter(p -> p.getCreatedAt() != null && p.getCreatedAt().isBefore(cutoff))
                .filter(p -> !"CASH".equalsIgnoreCase(p.getPaymentMethod()))
                .toList();

        for (Payment payment : stalePayments) {
            try {
                // Task 6: Before expiring a PENDING payment after 30 minutes, call adapter.queryStatus
                PaymentGatewayAdapter adapter = gatewayRegistry.getAdapter(payment.getPaymentMethod());
                GatewayStatusResult statusResult = adapter.queryStatus(payment.getTxRef());

                if (statusResult != null && statusResult.isReachable()) {
                    if ("PAID".equalsIgnoreCase(statusResult.getStatus())) {
                        // Saved from being wrongly expired!
                        log.info("Payment {} was confirmed PAID during expiry check. Transitioning to PAID.", payment.getTxRef());
                        paymentStateMachine.transition(payment, PaymentStatus.PAID,
                                PaymentTransitionSource.RECONCILIATION, "Pending payment confirmed paid during expiry check");
                        continue;
                    }
                } else if (statusResult != null && !statusResult.isReachable()) {
                    // On query failure, leave it PENDING until the next cycle
                    log.info("Gateway unreachable for payment {}. Leaving in PENDING status until next cycle.", payment.getTxRef());
                    continue;
                }

                // Otherwise, safely transition to EXPIRED
                paymentStateMachine.transition(payment, PaymentStatus.EXPIRED, PaymentTransitionSource.SCHEDULER,
                        "Pending payment timed out after 30 minutes");
                expiredCount++;
            } catch (Exception e) {
                log.error("Error evaluating pending payment {} for expiry: {}", payment.getTxRef(), e.getMessage());
            }
        }

        if (expiredCount > 0) {
            log.info("Expired {} stale pending payment(s)", expiredCount);
        }

        return expiredCount;
    }
}
