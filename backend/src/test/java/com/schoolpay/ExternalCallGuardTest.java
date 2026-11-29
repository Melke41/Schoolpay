package com.schoolpay;

import com.schoolpay.service.ExternalCallGuard;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.HttpClientErrorException;

import java.net.SocketTimeoutException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;

class ExternalCallGuardTest {

    @Test
    void retriesTransientTimeoutAndSucceeds() throws Exception {
        ExternalCallGuard guard = new ExternalCallGuard(5, Duration.ofSeconds(30), Clock.systemUTC());
        AtomicInteger attempts = new AtomicInteger(0);

        String result = guard.execute("test-svc", () -> {
            if (attempts.incrementAndGet() < 3) {
                throw new SocketTimeoutException("read timed out");
            }
            return "ok";
        }, 2, Duration.ofMillis(10));

        assertEquals("ok", result);
        assertEquals(3, attempts.get());
        assertEquals(ExternalCallGuard.State.CLOSED, guard.getState("test-svc"));
    }

    @Test
    void doesNotRetryOrTripOn4xxClientError() {
        ExternalCallGuard guard = new ExternalCallGuard(2, Duration.ofSeconds(30), Clock.systemUTC());
        AtomicInteger attempts = new AtomicInteger(0);

        for (int i = 0; i < 3; i++) {
            assertThrows(HttpClientErrorException.class, () ->
                    guard.execute("test-4xx", () -> {
                        attempts.incrementAndGet();
                        throw HttpClientErrorException.create(HttpStatus.BAD_REQUEST, "Bad", null, null, null);
                    }, 2, Duration.ofMillis(5)));
        }

        assertEquals(3, attempts.get(), "4xx errors must not be retried");
        assertEquals(ExternalCallGuard.State.CLOSED, guard.getState("test-4xx"));
    }

    @Test
    void tripsCircuitBreakerAfterThresholdAndRecoversAfterCooldown() throws Exception {
        AtomicLong nowMillis = new AtomicLong(1_000_000L);
        Clock mutableClock = new Clock() {
            @Override public ZoneOffset getZone() { return ZoneOffset.UTC; }
            @Override public Clock withZone(java.time.ZoneId zone) { return this; }
            @Override public Instant instant() { return Instant.ofEpochMilli(nowMillis.get()); }
        };

        ExternalCallGuard guard = new ExternalCallGuard(2, Duration.ofSeconds(30), mutableClock);

        // 2 failures trip the breaker
        for (int i = 0; i < 2; i++) {
            assertThrows(SocketTimeoutException.class, () ->
                    guard.execute("at-sms", () -> {
                        throw new SocketTimeoutException("timeout");
                    }, 0, Duration.ZERO));
        }

        assertEquals(ExternalCallGuard.State.OPEN, guard.getState("at-sms"));

        // Immediate call fails fast without invoking action
        AtomicInteger invokedWhileOpen = new AtomicInteger(0);
        assertThrows(ExternalCallGuard.CircuitOpenException.class, () ->
                guard.execute("at-sms", () -> {
                    invokedWhileOpen.incrementAndGet();
                    return "never";
                }, 0, Duration.ZERO));
        assertEquals(0, invokedWhileOpen.get());

        // Advance clock past 30s cooldown -> HALF_OPEN -> succeeds -> CLOSED
        nowMillis.addAndGet(31_000L);
        assertEquals(ExternalCallGuard.State.HALF_OPEN, guard.getState("at-sms"));

        String recovered = guard.execute("at-sms", () -> "recovered", 0, Duration.ZERO);
        assertEquals("recovered", recovered);
        assertEquals(ExternalCallGuard.State.CLOSED, guard.getState("at-sms"));
    }
}
