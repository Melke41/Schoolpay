package com.schoolpay.monitoring;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Tags;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

@Component
public class SchoolPayMetrics {

    private final MeterRegistry meterRegistry;
    private final Counter paymentCounter;
    private final Counter loginSuccessCounter;
    private final Counter loginFailureCounter;
    private final Counter smsCounter;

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
}
