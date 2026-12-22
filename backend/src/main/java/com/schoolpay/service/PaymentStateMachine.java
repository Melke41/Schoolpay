package com.schoolpay.service;

import com.schoolpay.exception.IllegalPaymentStateException;
import com.schoolpay.model.Payment;
import com.schoolpay.model.PaymentStatus;
import com.schoolpay.model.PaymentStatusHistory;
import com.schoolpay.model.PaymentTransitionSource;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.PaymentStatusHistoryRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.*;

@Component
@RequiredArgsConstructor
@Slf4j
public class PaymentStateMachine {

    private final PaymentRepository paymentRepository;
    private final PaymentStatusHistoryRepository paymentStatusHistoryRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    @org.springframework.context.annotation.Lazy
    private ChargeService chargeService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    @org.springframework.context.annotation.Lazy
    private PlatformFeeLedgerService platformFeeLedgerService;

    @org.springframework.beans.factory.annotation.Autowired
    private ReceiptNoticeStore notices;

    private static final Map<PaymentStatus, Set<PaymentStatus>> ALLOWED_TRANSITIONS = new EnumMap<>(PaymentStatus.class);

    static {
        ALLOWED_TRANSITIONS.put(PaymentStatus.PENDING, Set.of(
                PaymentStatus.PAID,
                PaymentStatus.FAILED,
                PaymentStatus.EXPIRED,
                PaymentStatus.CANCELLED
        ));
        ALLOWED_TRANSITIONS.put(PaymentStatus.PAID, Set.of(
                PaymentStatus.REFUNDED
        ));
        ALLOWED_TRANSITIONS.put(PaymentStatus.FAILED, Collections.emptySet());
        ALLOWED_TRANSITIONS.put(PaymentStatus.EXPIRED, Collections.emptySet());
        ALLOWED_TRANSITIONS.put(PaymentStatus.CANCELLED, Collections.emptySet());
        ALLOWED_TRANSITIONS.put(PaymentStatus.REFUNDED, Collections.emptySet());
    }

    public boolean isValidTransition(PaymentStatus from, PaymentStatus to) {
        if (from == null || to == null) {
            return false;
        }
        if (from == to) {
            return true;
        }
        Set<PaymentStatus> targets = ALLOWED_TRANSITIONS.get(from);
        return targets != null && targets.contains(to);
    }

    @Transactional
    public Payment transition(Payment payment, PaymentStatus targetStatus, PaymentTransitionSource source, String reason) {
        if (payment == null) {
            throw new IllegalArgumentException("Payment cannot be null");
        }
        if (targetStatus == null) {
            throw new IllegalArgumentException("Target status cannot be null");
        }
        if (source == null) {
            throw new IllegalArgumentException("Transition source cannot be null");
        }

        // Re-read under lock to serialize concurrent attempts and retries
        Payment activePayment = payment;
        if (payment.getId() != null) {
            activePayment = paymentRepository.findByIdWithLock(payment.getId()).orElse(payment);
        }

        PaymentStatus currentStatus = parseStatus(activePayment.getStatus());

        // Idempotent no-op if already in the target status
        if (currentStatus == targetStatus) {
            log.info("Payment {} is already in status {}. Idempotent no-op.", activePayment.getId(), targetStatus);
            return activePayment;
        }

        boolean allowed = isValidTransition(currentStatus, targetStatus);
        // Special restriction: EXPIRED -> PAID is legal ONLY when the transition source is the manual review resolution (ADMIN_REVIEW)
        // AND a non-blank reason is supplied. Late webhooks or other automated sources must never transition directly.
        if (!allowed && currentStatus == PaymentStatus.EXPIRED && targetStatus == PaymentStatus.PAID) {
            if (source == PaymentTransitionSource.ADMIN_REVIEW && reason != null && !reason.trim().isEmpty()) {
                allowed = true;
            }
        }

        if (!allowed) {
            String errorMsg = String.format("Illegal payment transition from %s to %s for payment ID %d (txRef: %s, source: %s)",
                    currentStatus, targetStatus, activePayment.getId(), activePayment.getTxRef(), source);
            log.warn(errorMsg);
            throw new IllegalPaymentStateException(currentStatus.name(), targetStatus.name());
        }

        String fromStatusStr = currentStatus.name();
        String toStatusStr = targetStatus.name();

        activePayment.setStatus(toStatusStr);
        if (targetStatus == PaymentStatus.PAID && activePayment.getPaidAt() == null) {
            activePayment.setPaidAt(LocalDateTime.now());
        }

        Payment updatedPayment = paymentRepository.save(activePayment);

        PaymentStatusHistory history = PaymentStatusHistory.builder()
                .payment(updatedPayment)
                .fromStatus(fromStatusStr)
                .toStatus(toStatusStr)
                .reason(reason)
                .source(source.name())
                .createdAt(LocalDateTime.now())
                .build();
        paymentStatusHistoryRepository.save(history);

        log.info("Payment {} transitioned from {} to {} via {} [Reason: {}]",
                activePayment.getId(), fromStatusStr, toStatusStr, source, reason);

        if (targetStatus == PaymentStatus.PAID && chargeService != null
                && updatedPayment.getSchool() != null && updatedPayment.getStudent() != null
                && updatedPayment.getFeeType() != null && updatedPayment.getMonth() != null
                && updatedPayment.getYear() != null) {
            com.schoolpay.model.StudentCharge charge = updatedPayment.getCharge();
            if (charge == null) {
                charge = chargeService.ensureCharge(
                        updatedPayment.getSchool().getId(),
                        updatedPayment.getStudent().getId(),
                        updatedPayment.getFeeType().getId(),
                        updatedPayment.getMonth(),
                        updatedPayment.getYear()
                );
            }
            if (charge != null) {
                chargeService.applyPayment(charge.getId(), updatedPayment.getId());
            }
        }

        if (targetStatus == PaymentStatus.PAID && platformFeeLedgerService != null) {
            try {
                platformFeeLedgerService.recordAccruedFee(updatedPayment);
            } catch (Exception e) {
                log.error("Failed to record accrued platform fee for payment ID {}: {}", updatedPayment.getId(), e.getMessage(), e);
            }
        } else if (targetStatus == PaymentStatus.REFUNDED && platformFeeLedgerService != null) {
            try {
                platformFeeLedgerService.voidFee(updatedPayment);
            } catch (Exception e) {
                log.error("Failed to void platform fee for payment ID {}: {}", updatedPayment.getId(), e.getMessage(), e);
            }
        }

        if (targetStatus == PaymentStatus.PAID && notices != null) {
            notices.enqueue(updatedPayment);
        }
        return updatedPayment;
    }

    public PaymentStatus parseStatus(String statusStr) {
        if (statusStr == null || statusStr.trim().isEmpty()) {
            return PaymentStatus.PENDING;
        }
        try {
            return PaymentStatus.valueOf(statusStr.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            log.error("Unknown payment status string: '{}', defaulting to PENDING", statusStr);
            return PaymentStatus.PENDING;
        }
    }
}
