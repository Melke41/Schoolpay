package com.schoolpay;

import com.schoolpay.config.RateLimitConfig;
import com.schoolpay.exception.RateLimitExceededException;
import com.schoolpay.model.LoginAttempt;
import com.schoolpay.repository.LoginAttemptRepository;
import com.schoolpay.service.RateLimitService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.Mockito;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

public class RateLimitServiceTest {

    private LoginAttemptRepository loginAttemptRepository;
    private RateLimitService rateLimitService;
    private RateLimitConfig config;

    @BeforeEach
    void setUp() {
        loginAttemptRepository = Mockito.mock(LoginAttemptRepository.class);
        config = new RateLimitConfig();
        // default config: login=5/15m, api=100/1m, refresh=10/1m
        rateLimitService = new RateLimitService();
        ReflectionTestUtils.setField(rateLimitService, "loginAttemptRepository", loginAttemptRepository);
        ReflectionTestUtils.setField(rateLimitService, "config", config);
    }

    @Test
    void checkLoginRateLimit_allowsUpToLimit_thenBlocks() {
        String phone = "0911000003";

        for (int i = 0; i < 5; i++) {
            assertDoesNotThrow(() -> rateLimitService.checkLoginRateLimit(phone));
        }

        RateLimitExceededException ex = assertThrows(RateLimitExceededException.class,
                () -> rateLimitService.checkLoginRateLimit(phone));
        assertTrue(ex.getMessage().contains("Too many login attempts"));

        // Different phone should still be allowed
        assertDoesNotThrow(() -> rateLimitService.checkLoginRateLimit("0922000004"));
    }

    @Test
    void checkRefreshRateLimit_allowsUpToLimit_thenBlocks() {
        String ip = "127.0.0.1";

        for (int i = 0; i < 10; i++) {
            assertDoesNotThrow(() -> rateLimitService.checkRefreshRateLimit(ip));
        }

        RateLimitExceededException ex = assertThrows(RateLimitExceededException.class,
                () -> rateLimitService.checkRefreshRateLimit(ip));
        assertTrue(ex.getMessage().contains("Too many token refresh attempts"));
    }

    @Test
    void checkAccountLocked_whenFailedAttemptsExceedsLimit_throwsLockout() {
        String phone = "0911000003";
        when(loginAttemptRepository.countFailedAttempts(eq(phone), any(LocalDateTime.class)))
                .thenReturn(5L);

        RateLimitExceededException ex = assertThrows(RateLimitExceededException.class,
                () -> rateLimitService.checkAccountLocked(phone));
        assertTrue(ex.getMessage().contains("temporarily locked"));
    }

    @Test
    void checkAccountLocked_whenFailedAttemptsUnderLimit_doesNotThrow() {
        String phone = "0911000003";
        when(loginAttemptRepository.countFailedAttempts(eq(phone), any(LocalDateTime.class)))
                .thenReturn(3L);

        assertDoesNotThrow(() -> rateLimitService.checkAccountLocked(phone));
    }

    @Test
    void recordLoginAttempt_savesAttemptWithDetails() {
        rateLimitService.recordLoginAttempt("0911000003", "ADMIN", false, "192.168.1.1");

        ArgumentCaptor<LoginAttempt> captor = ArgumentCaptor.forClass(LoginAttempt.class);
        verify(loginAttemptRepository).save(captor.capture());

        LoginAttempt saved = captor.getValue();
        assertEquals("0911000003", saved.getIdentifier());
        assertEquals("ADMIN", saved.getAttemptType());
        assertFalse(saved.getSuccess());
        assertEquals("192.168.1.1", saved.getIpAddress());
        assertNotNull(saved.getAttemptedAt());
    }

    @Test
    void cleanupOldData_clearsBucketsAndDeletesOldAttempts() {
        rateLimitService.cleanupOldData();

        verify(loginAttemptRepository).deleteByAttemptedAtBefore(any(LocalDateTime.class));
    }
}
