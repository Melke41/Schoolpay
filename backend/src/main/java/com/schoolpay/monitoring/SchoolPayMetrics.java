package com.schoolpay.monitoring;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

@Component
public class SchoolPayMetrics {

    private final MeterRegistry meterRegistry;
    private final Counter paymentCounter;
    private final Counter loginSuccessCounter;
    private final Counter loginFailureCounter;
    private final Counter smsCounter;
    private final Counter webhookRejectedCounter;
    private final Counter webhookReplayedCounter;
    private final Counter paymentReviewQueuedCounter;
    private final Counter reconciliationRunFailedCounter;
    private final Counter smsFailedCounter;

    public SchoolPayMetrics(MeterRegistry meterRegistry) {
        this.meterRegistry = meterRegistry;

        this.paymentCounter = Counter.builder("schoolpay.payments.total")
            .description("Total payments processed")
            .register(meterRegistry);

        this.loginSuccessCounter = Counter.builder("schoolpay.auth.login.success")
            .description("Successful logins")
            .register(meterRegistry);

        this.loginFailureCounter = Counter.builder("schoolpay.auth.login.failure")
            .description("Failed login attempts")
            .register(meterRegistry);

        this.smsCounter = Counter.builder("schoolpay.sms.sent")
            .description("SMS messages sent")
            .register(meterRegistry);

        this.webhookRejectedCounter = Counter.builder("webhook_rejected")
            .description("Rejected webhooks due to invalid signature or bad payload")
            .register(meterRegistry);

        this.webhookReplayedCounter = Counter.builder("webhook_replayed")
            .description("Duplicate replayed webhooks detected")
            .register(meterRegistry);

        this.paymentReviewQueuedCounter = Counter.builder("payment_review_queued")
            .description("Payments queued for manual review")
            .register(meterRegistry);

        this.reconciliationRunFailedCounter = Counter.builder("reconciliation_run_failed")
            .description("Failed daily payment reconciliation executions")
            .register(meterRegistry);

        this.smsFailedCounter = Counter.builder("sms_failed")
            .description("SMS dispatch failures")
            .register(meterRegistry);
    }

    public void recordPayment(String method, BigDecimal amount) {
        try {
            paymentCounter.increment();
            if (amount != null) {
                meterRegistry.gauge("schoolpay.payments.last_amount", amount.doubleValue());
            }
        } catch (Exception ignored) {
            // Metrics failure must never break payments
        }
    }

    public void recordLoginSuccess(String role) {
        try {
            loginSuccessCounter.increment();
            if (role != null) {
                meterRegistry.counter("schoolpay.auth.login.success.by_role", "role", role).increment();
            }
        } catch (Exception ignored) {
        }
    }

    public void recordLoginFailure() {
        try {
            loginFailureCounter.increment();
        } catch (Exception ignored) {
        }
    }

    public void recordSmsSent(String type) {
        try {
            smsCounter.increment();
            if (type != null) {
                meterRegistry.counter("schoolpay.sms.sent.by_type", "type", type).increment();
            }
        } catch (Exception ignored) {
        }
    }

    public void recordWebhookRejected(String gateway, String reason) {
        try {
            webhookRejectedCounter.increment();
            if (gateway != null) {
                meterRegistry.counter("webhook_rejected.by_gateway", "gateway", gateway).increment();
            }
        } catch (Exception ignored) {
        }
    }

    public void recordWebhookReplayed(String gateway) {
        try {
            webhookReplayedCounter.increment();
            if (gateway != null) {
                meterRegistry.counter("webhook_replayed.by_gateway", "gateway", gateway).increment();
            }
        } catch (Exception ignored) {
        }
    }

    public void recordPaymentReviewQueued(String reason) {
        try {
            paymentReviewQueuedCounter.increment();
            if (reason != null) {
                meterRegistry.counter("payment_review_queued.by_reason", "reason", reason).increment();
            }
        } catch (Exception ignored) {
        }
    }

    public void recordReconciliationRunFailed() {
        try {
            reconciliationRunFailedCounter.increment();
        } catch (Exception ignored) {
        }
    }

    public void recordScheduledJobFailed(String jobName) {
        try {
            meterRegistry.counter("scheduled_job_failed", "job", jobName != null ? jobName : "unknown").increment();
        } catch (Exception ignored) {
        }
    }

    public void recordSmsFailed(String type) {
        try {
            smsFailedCounter.increment();
            if (type != null) {
                meterRegistry.counter("sms_failed.by_type", "type", type).increment();
            }
        } catch (Exception ignored) {
        }
    }
}
