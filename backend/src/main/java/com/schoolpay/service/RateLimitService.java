package com.schoolpay.service;

import com.schoolpay.config.RateLimitConfig;
import com.schoolpay.exception.RateLimitExceededException;
import com.schoolpay.model.LoginAttempt;
import com.schoolpay.repository.LoginAttemptRepository;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.Refill;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.concurrent.ConcurrentHashMap;

@Service
@Slf4j
public class RateLimitService {

    @Autowired
    private RateLimitConfig config;

    @Autowired
    private LoginAttemptRepository loginAttemptRepository;

    @Autowired(required = false)
    private com.schoolpay.util.LogMasker logMasker = new com.schoolpay.util.LogMasker();

    // In-memory buckets per identifier
    private final ConcurrentHashMap<String, Bucket> loginBuckets = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Bucket> apiBuckets = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Bucket> refreshBuckets = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Bucket> reconciliationBuckets = new ConcurrentHashMap<>();

    // Check login rate limit
    public void checkLoginRateLimit(String identifier) {
        Bucket bucket = loginBuckets.computeIfAbsent(
            identifier, k -> createLoginBucket());
        
        if (!bucket.tryConsume(1)) {
            throw new RateLimitExceededException(
                "Too many login attempts. " +
                "Please wait 15 minutes before trying again.");
        }
    }

    // Check API rate limit
    public void checkApiRateLimit(String identifier) {
        Bucket bucket = apiBuckets.computeIfAbsent(
            identifier, k -> createApiBucket());
        
        if (!bucket.tryConsume(1)) {
            throw new RateLimitExceededException(
                "Too many requests. " +
                "Please slow down.");
        }
    }

    public void checkReconciliationRateLimit(String identifier) {
        Bucket bucket = reconciliationBuckets.computeIfAbsent(
            identifier, k -> Bucket.builder()
                .addLimit(Bandwidth.classic(5, Refill.intervally(5, Duration.ofMinutes(15))))
                .build());

        if (!bucket.tryConsume(1)) {
            throw new RateLimitExceededException(
                "Too many manual reconciliation requests. Please wait 15 minutes.");
        }
    }

    // Check refresh token rate limit
    public void checkRefreshRateLimit(String identifier) {
        Bucket bucket = refreshBuckets.computeIfAbsent(
            identifier, k -> createRefreshBucket());
        
        if (!bucket.tryConsume(1)) {
            throw new RateLimitExceededException(
                "Too many token refresh attempts. " +
                "Please wait before trying again.");
        }
    }

    // Record login attempt
    @Transactional
    public void recordLoginAttempt(
            String identifier, 
            String type,
            boolean success,
            String ipAddress) {
        LoginAttempt attempt = new LoginAttempt();
        attempt.setIdentifier(identifier);
        attempt.setAttemptType(type);
        attempt.setSuccess(success);
        attempt.setIpAddress(ipAddress);
        attempt.setAttemptedAt(LocalDateTime.now());
        loginAttemptRepository.save(attempt);
    }

    // Check if account is locked (too many failures)
    public void checkAccountLocked(String phone) {
        LocalDateTime windowStart = LocalDateTime.now()
            .minusMinutes(config.getLogin().getWindowMinutes());
        
        Long failedAttempts = loginAttemptRepository
            .countFailedAttempts(phone, windowStart);
        
        if (failedAttempts != null && failedAttempts >= config.getLogin().getRequests()) {
            log.warn("Account locked: {}", logMasker.maskPhone(phone));
            throw new RateLimitExceededException(
                "Account temporarily locked due to " +
                "too many failed attempts. " +
                "Please try again in 15 minutes.");
        }
    }

    private Bucket createLoginBucket() {
        return Bucket.builder()
            .addLimit(Bandwidth.classic(
                config.getLogin().getRequests(),
                Refill.intervally(
                    config.getLogin().getRequests(),
                    Duration.ofMinutes(config.getLogin().getWindowMinutes())
                )))
            .build();
    }

    private Bucket createApiBucket() {
        return Bucket.builder()
            .addLimit(Bandwidth.classic(
                config.getApi().getRequests(),
                Refill.intervally(
                    config.getApi().getRequests(),
                    Duration.ofMinutes(config.getApi().getWindowMinutes())
                )))
            .build();
    }

    private Bucket createRefreshBucket() {
        return Bucket.builder()
            .addLimit(Bandwidth.classic(
                config.getRefresh().getRequests(),
                Refill.intervally(
                    config.getRefresh().getRequests(),
                    Duration.ofMinutes(config.getRefresh().getWindowMinutes())
                )))
            .build();
    }

    // Cleanup old buckets and attempts periodically
    @Transactional
    public void cleanupOldData() {
        loginBuckets.clear();
        apiBuckets.clear();
        refreshBuckets.clear();
        loginAttemptRepository.deleteByAttemptedAtBefore(
            LocalDateTime.now().minusHours(24));
    }
}
