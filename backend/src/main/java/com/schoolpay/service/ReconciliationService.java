package com.schoolpay.service;

import com.schoolpay.gateway.GatewayRegistry;
import com.schoolpay.gateway.GatewayStatusResult;
import com.schoolpay.gateway.PaymentGatewayAdapter;
import com.schoolpay.model.*;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.PaymentReviewQueueRepository;
import com.schoolpay.repository.ReconciliationRunRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
@com.schoolpay.annotation.CrossTenantAccess(reason = "System-wide automated reconciliation of payments with gateway")
public class ReconciliationService {

    private final ReconciliationRunRepository reconciliationRunRepository;
    private final PaymentRepository paymentRepository;
    private final GatewayRegistry gatewayRegistry;
    private final PaymentStateMachine paymentStateMachine;
    private final PaymentReviewQueueRepository paymentReviewQueueRepository;
    private final AdvisoryLockService advisoryLockService;

    @Transactional
    public ReconciliationRun executeReconciliation() {
        boolean locked = advisoryLockService.tryLock(AdvisoryLockService.RECONCILIATION_LOCK_ID);
        if (!locked) {
            log.warn("Reconciliation job already in progress by another node. Skipping this run.");
            return null;
        }

        ReconciliationRun run = ReconciliationRun.builder()
                .startedAt(LocalDateTime.now())
                .status("RUNNING")
                .checkedCount(0)
                .matchedCount(0)
                .fixedCount(0)
                .flaggedCount(0)
                .build();
        run = reconciliationRunRepository.save(run);

        try {
            LocalDateTime threeDaysAgo = LocalDateTime.now().minusDays(3);
            List<Payment> candidatePayments = paymentRepository.findAll().stream()
                    .filter(p -> p.getCreatedAt() != null && p.getCreatedAt().isAfter(threeDaysAgo))
                    .filter(p -> ("PENDING".equalsIgnoreCase(p.getStatus()) || "PAID".equalsIgnoreCase(p.getStatus())))
                    .filter(p -> !"CASH".equalsIgnoreCase(p.getPaymentMethod()))
                    .filter(p -> p.getTxRef() != null && !p.getTxRef().isBlank())
                    .toList();

            int checked = 0;
            int matched = 0;
            int fixed = 0;
            int flagged = 0;

            for (Payment payment : candidatePayments) {
                checked++;
                try {
                    PaymentGatewayAdapter adapter = gatewayRegistry.getAdapter(payment.getPaymentMethod());
                    GatewayStatusResult gatewayStatus = adapter.queryStatus(payment.getTxRef());

                    if (gatewayStatus != null && gatewayStatus.isReachable()) {
                        String localStatus = payment.getStatus();
                        String remoteStatus = gatewayStatus.getStatus();

                        if ("PENDING".equalsIgnoreCase(localStatus)) {
                            if ("PAID".equalsIgnoreCase(remoteStatus)) {
                                paymentStateMachine.transition(payment, PaymentStatus.PAID,
                                        PaymentTransitionSource.RECONCILIATION, "Reconciliation resolved PAID status from gateway");
                                fixed++;
                            } else if ("FAILED".equalsIgnoreCase(remoteStatus)) {
                                paymentStateMachine.transition(payment, PaymentStatus.FAILED,
                                        PaymentTransitionSource.RECONCILIATION, "Reconciliation resolved FAILED status from gateway");
                                fixed++;
                            } else {
                                matched++;
                            }
                        } else if ("PAID".equalsIgnoreCase(localStatus)) {
                            if ("PAID".equalsIgnoreCase(remoteStatus)) {
                                matched++;
                            } else {
                                // Conflict: Local is PAID but remote is FAILED, UNKNOWN, or other
                                log.warn("Reconciliation status conflict for payment {}: local=PAID, remote={}",
                                        payment.getTxRef(), remoteStatus);
                                paymentReviewQueueRepository.save(PaymentReviewQueue.builder()
                                        .payment(payment)
                                        .txRef(payment.getTxRef())
                                        .reason("STATUS_CONFLICT")
                                        .details(String.format("Local status is PAID but gateway %s reported status %s",
                                                adapter.getGatewayName(), remoteStatus))
                                        .status("OPEN")
                                        .build());
                                flagged++;
                            }
                        }
                    } else {
                        // Remote gateway unreachable or returned unknown, leave safe as is
                        matched++;
                    }
                } catch (Exception e) {
                    log.error("Error reconciling payment {}: {}", payment.getTxRef(), e.getMessage());
                    // Never let one failing payment abort the whole reconciliation run
                }
            }

            run.setCheckedCount(checked);
            run.setMatchedCount(matched);
            run.setFixedCount(fixed);
            run.setFlaggedCount(flagged);
            run.setStatus("COMPLETED");
            run.setFinishedAt(LocalDateTime.now());
            log.info("Reconciliation run completed: checked={}, matched={}, fixed={}, flagged={}",
                    checked, matched, fixed, flagged);

        } catch (Exception e) {
            log.error("Fatal error during reconciliation run: {}", e.getMessage(), e);
            run.setStatus("FAILED");
            run.setErrorMessage(e.getMessage() != null ? e.getMessage().substring(0, Math.min(e.getMessage().length(), 500)) : "Unknown error");
            run.setFinishedAt(LocalDateTime.now());
        } finally {
            advisoryLockService.unlock(AdvisoryLockService.RECONCILIATION_LOCK_ID);
        }

        return reconciliationRunRepository.save(run);
    }

    @Transactional(readOnly = true)
    public List<ReconciliationRun> getRecentRuns() {
        return reconciliationRunRepository.findTop30ByOrderByStartedAtDesc();
    }
}
