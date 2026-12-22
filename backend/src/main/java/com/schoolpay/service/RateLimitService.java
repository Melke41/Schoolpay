package com.schoolpay.service;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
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
import java.util.function.Supplier;

/**
 * Token-bucket rate limiter backed by bounded Caffeine caches.
 *
 * <p>Memory safety: each bucket cache is bounded to {@value #MAX_BUCKETS_PER_CACHE} entries
 * and expires entries after {@value #BUCKET_EXPIRE_HOURS} hour(s) of inactivity so spoofed IP
 * or identifier floods cannot trigger JVM OOM.
 *
 * <p>Single-instance limitation: buckets are stored in local JVM heap and are not shared
 * across replicas. Horizontal scaling beyond 1 backend instance requires replacing the
 * in-memory Caffeine caches with a distributed Bucket4j {@code ProxyManager} (e.g., Redis
 * or PostgreSQL).
 */
@Service
@Slf4j
public class RateLimitService {

    static final long MAX_BUCKETS_PER_CACHE = 10_000L;
    static final long BUCKET_EXPIRE_HOURS = 1L;

    @Autowired
    private RateLimitConfig config;

    @Autowired
    private LoginAttemptRepository loginAttemptRepository;

    @Autowired(required = false)
    private com.schoolpay.util.LogMasker logMasker = new com.schoolpay.util.LogMasker();

    // Bounded size- and TTL-evicting in-memory buckets per identifier
    private final Cache<String, Bucket> loginBuckets = newBucketCache();
    private final Cache<String, Bucket> apiBuckets = newBucketCache();
    private final Cache<String, Bucket> refreshBuckets = newBucketCache();
    private final Cache<String, Bucket> reconciliationBuckets = newBucketCache();
    private final Cache<String, Bucket> schoolRegistrationBuckets = newBucketCache();
    private final Cache<String, Bucket> webhookBuckets = newBucketCache();
    private final Cache<String, Bucket> authIpBuckets = newBucketCache();

    private static Cache<String, Bucket> newBucketCache() {
        return Caffeine.newBuilder()
            .maximumSize(MAX_BUCKETS_PER_CACHE)
            .expireAfterAccess(Duration.ofHours(BUCKET_EXPIRE_HOURS))
            .build();
    }

    // Check login rate limit
    public void checkLoginRateLimit(String identifier) {
        consumeOrThrow(
            loginBuckets,
            identifier,
            this::createLoginBucket,
            "Too many login attempts. Please wait 15 minutes before trying again.");
    }

    // Check API rate limit
    public void checkApiRateLimit(String identifier) {
        consumeOrThrow(
            apiBuckets,
            identifier,
            this::createApiBucket,
            "Too many requests. Please slow down.");
    }

    public void checkReconciliationRateLimit(String identifier) {
        consumeOrThrow(
            reconciliationBuckets,
            identifier,
            this::createReconciliationBucket,
            "Too many manual reconciliation requests. Please wait 15 minutes.");
    }

    // Check refresh token rate limit
    public void checkRefreshRateLimit(String identifier) {
        consumeOrThrow(
            refreshBuckets,
            identifier,
            this::createRefreshBucket,
            "Too many token refresh attempts. Please wait before trying again.");
    }

    public void checkSchoolRegistrationRateLimit(String ipAddress) {
        consumeOrThrow(
            schoolRegistrationBuckets,
            ipAddress,
            this::createSchoolRegistrationBucket,
            "Too many school registration attempts. Please try again later.");
    }

    public void checkWebhookRateLimit(String ipAddress) {
        consumeOrThrow(
            webhookBuckets,
            ipAddress,
            this::createWebhookBucket,
            "Too many webhook requests.");
    }

    public void checkAuthIpRateLimit(String ipAddress) {
        consumeOrThrow(
            authIpBuckets,
            ipAddress,
            this::createAuthIpBucket,
            "Too many authentication attempts from this IP. Please wait before trying again.");
    }

    private void consumeOrThrow(
            Cache<String, Bucket> cache,
            String identifier,
            Supplier<Bucket> bucketFactory,
            String errorMessage) {
        String key = (identifier != null && !identifier.isBlank()) ? identifier : "unknown";
        Bucket bucket = cache.get(key, k -> bucketFactory.get());
        if (bucket != null && !bucket.tryConsume(1)) {
            throw new RateLimitExceededException(errorMessage);
        }
    }

    // Record login attempt
    @Transactional(propagation=org.springframework.transaction.annotation.Propagation.REQUIRES_NEW)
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

    public void clearStepUpFailures(long actor) {
        loginBuckets.invalidate("security-"+actor);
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

    private Bucket createReconciliationBucket() {
        return Bucket.builder()
            .addLimit(Bandwidth.classic(5, Refill.intervally(5, Duration.ofMinutes(15))))
            .build();
    }

    private Bucket createSchoolRegistrationBucket() {
        int requests = (config != null && config.getSchoolRegistration() != null)
                ? config.getSchoolRegistration().getRequests()
                : 20;
        int windowMinutes = (config != null && config.getSchoolRegistration() != null)
                ? config.getSchoolRegistration().getWindowMinutes()
                : 1;
        return Bucket.builder()
            .addLimit(Bandwidth.classic(requests, Refill.intervally(requests, Duration.ofMinutes(windowMinutes))))
            .build();
    }

    private Bucket createWebhookBucket() {
        return Bucket.builder()
            .addLimit(Bandwidth.classic(300, Refill.intervally(300, Duration.ofMinutes(1))))
            .build();
    }

    private Bucket createAuthIpBucket() {
        int limit = Math.max(config.getLogin().getRequests() * 4, 20);
        return Bucket.builder()
            .addLimit(Bandwidth.classic(
                limit,
                Refill.intervally(
                    limit,
                    Duration.ofMinutes(config.getLogin().getWindowMinutes())
                )))
            .build();
    }

    // Cleanup old buckets and attempts periodically
    @Transactional
    public void cleanupOldData() {
        loginBuckets.invalidateAll();
        apiBuckets.invalidateAll();
        refreshBuckets.invalidateAll();
        reconciliationBuckets.invalidateAll();
        schoolRegistrationBuckets.invalidateAll();
        webhookBuckets.invalidateAll();
        authIpBuckets.invalidateAll();
        loginAttemptRepository.deleteByAttemptedAtBefore(
            LocalDateTime.now().minusHours(24));
    }

    public long getApiBucketEstimatedSize() {
        apiBuckets.cleanUp();
        return apiBuckets.estimatedSize();
    }

    public long getLoginBucketEstimatedSize() {
        loginBuckets.cleanUp();
        return loginBuckets.estimatedSize();
    }
}
