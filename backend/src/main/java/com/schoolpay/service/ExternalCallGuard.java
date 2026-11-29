package com.schoolpay.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;

import java.io.IOException;
import java.net.SocketTimeoutException;
import java.time.Clock;
import java.time.Duration;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Lightweight, dependency-free resilience guard for external HTTP/SDK calls
 * (Supabase Storage, Africa's Talking SMS, Chapa).
 * Provides a per-service 3-state circuit breaker (CLOSED -> OPEN -> HALF_OPEN)
 * and bounded retries with exponential backoff + jitter for transient failures.
 */
@Component
@Slf4j
public class ExternalCallGuard {

    public enum State {
        CLOSED, OPEN, HALF_OPEN
    }

    public static class CircuitOpenException extends RuntimeException {
        public CircuitOpenException(String serviceName) {
            super("Circuit breaker is OPEN for external service: " + serviceName);
        }
    }

    private static final class BreakerState {
        final AtomicReference<State> state = new AtomicReference<>(State.CLOSED);
        final AtomicInteger consecutiveFailures = new AtomicInteger(0);
        final AtomicLong openedAtMillis = new AtomicLong(0L);
    }

    private final ConcurrentHashMap<String, BreakerState> breakers = new ConcurrentHashMap<>();
    private final int failureThreshold;
    private final long openDurationMillis;
    private final Clock clock;

    public ExternalCallGuard() {
        this(5, Duration.ofSeconds(30), Clock.systemUTC());
    }

    public ExternalCallGuard(int failureThreshold, Duration openDuration, Clock clock) {
        this.failureThreshold = failureThreshold;
        this.openDurationMillis = openDuration.toMillis();
        this.clock = clock;
    }

    public <T> T execute(String serviceName, Callable<T> action, int maxRetries, Duration initialBackoff) throws Exception {
        BreakerState breaker = breakers.computeIfAbsent(serviceName, k -> new BreakerState());
        checkCircuit(serviceName, breaker);

        int attempts = Math.max(1, maxRetries + 1);
        long backoffMs = Math.max(0L, initialBackoff.toMillis());
        Exception lastException = null;

        for (int attempt = 1; attempt <= attempts; attempt++) {
            try {
                T result = action.call();
                onSuccess(serviceName, breaker);
                return result;
            } catch (HttpClientErrorException clientError) {
                // 4xx client errors are not transient; do not trip circuit breaker or retry.
                throw clientError;
            } catch (Exception ex) {
                lastException = ex;
                if (!isTransient(ex) || attempt == attempts) {
                    onFailure(serviceName, breaker, ex);
                    throw ex;
                }
                long jitter = backoffMs > 0 ? ThreadLocalRandom.current().nextLong(0, Math.max(1, backoffMs / 2)) : 0;
                long sleepMs = backoffMs + jitter;
                log.warn("External call [{}] attempt {}/{} failed transiently ({}); retrying in {} ms",
                        serviceName, attempt, attempts, ex.getMessage(), sleepMs);
                if (sleepMs > 0) {
                    try {
                        Thread.sleep(sleepMs);
                    } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        onFailure(serviceName, breaker, ie);
                        throw ie;
                    }
                }
                backoffMs = Math.min(backoffMs * 2L, 5000L);
            }
        }
        onFailure(serviceName, breaker, lastException);
        throw lastException;
    }

    public State getState(String serviceName) {
        BreakerState breaker = breakers.get(serviceName);
        if (breaker == null) {
            return State.CLOSED;
        }
        if (breaker.state.get() == State.OPEN
                && clock.millis() - breaker.openedAtMillis.get() >= openDurationMillis) {
            return State.HALF_OPEN;
        }
        return breaker.state.get();
    }

    private void checkCircuit(String serviceName, BreakerState breaker) {
        State current = breaker.state.get();
        if (current == State.OPEN) {
            long elapsed = clock.millis() - breaker.openedAtMillis.get();
            if (elapsed >= openDurationMillis) {
                if (breaker.state.compareAndSet(State.OPEN, State.HALF_OPEN)) {
                    log.info("Circuit breaker [{}] transitioned OPEN -> HALF_OPEN after {} ms", serviceName, elapsed);
                }
            } else {
                throw new CircuitOpenException(serviceName);
            }
        }
    }

    private void onSuccess(String serviceName, BreakerState breaker) {
        State prev = breaker.state.getAndSet(State.CLOSED);
        breaker.consecutiveFailures.set(0);
        if (prev != State.CLOSED) {
            log.info("Circuit breaker [{}] recovered: {} -> CLOSED", serviceName, prev);
        }
    }

    private void onFailure(String serviceName, BreakerState breaker, Exception ex) {
        int failures = breaker.consecutiveFailures.incrementAndGet();
        if (breaker.state.get() == State.HALF_OPEN || failures >= failureThreshold) {
            breaker.openedAtMillis.set(clock.millis());
            State prev = breaker.state.getAndSet(State.OPEN);
            if (prev != State.OPEN) {
                log.error("Circuit breaker [{}] tripped {} -> OPEN after {} failures: {}",
                        serviceName, prev, failures, ex.getMessage());
            }
        }
    }

    private boolean isTransient(Exception ex) {
        if (ex instanceof ResourceAccessException
                || ex instanceof SocketTimeoutException
                || ex instanceof IOException) {
            return true;
        }
        Throwable cause = ex.getCause();
        while (cause != null) {
            if (cause instanceof SocketTimeoutException || cause instanceof IOException) {
                return true;
            }
            cause = cause.getCause();
        }
        String msg = ex.getMessage();
        return msg != null && (msg.contains("502") || msg.contains("503") || msg.contains("504") || msg.contains("timeout"));
    }
}
