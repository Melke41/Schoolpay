package com.schoolpay;

import com.schoolpay.config.RateLimitConfig;
import com.schoolpay.config.RateLimitFilter;
import com.schoolpay.exception.RateLimitExceededException;
import com.schoolpay.repository.LoginAttemptRepository;
import com.schoolpay.service.RateLimitService;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class RateLimitEnforcementTest {

    private LoginAttemptRepository loginAttemptRepository;
    private RateLimitConfig config;
    private RateLimitService rateLimitService;
    private RateLimitFilter rateLimitFilter;

    @BeforeEach
    void setUp() {
        loginAttemptRepository = Mockito.mock(LoginAttemptRepository.class);
        config = new RateLimitConfig();
        rateLimitService = new RateLimitService();
        ReflectionTestUtils.setField(rateLimitService, "loginAttemptRepository", loginAttemptRepository);
        ReflectionTestUtils.setField(rateLimitService, "config", config);

        rateLimitFilter = new RateLimitFilter();
        ReflectionTestUtils.setField(rateLimitFilter, "rateLimitService", rateLimitService);
    }

    @Test
    @DisplayName("API rate limit allows up to configured requests per IP, then blocks")
    void checkApiRateLimit_allowsUpToLimit_thenBlocks() {
        config.getApi().setRequests(3);
        config.getApi().setWindowMinutes(1);

        String clientIp = "10.10.0.1";
        for (int i = 0; i < 3; i++) {
            assertDoesNotThrow(() -> rateLimitService.checkApiRateLimit(clientIp));
        }

        RateLimitExceededException ex = assertThrows(RateLimitExceededException.class,
                () -> rateLimitService.checkApiRateLimit(clientIp));
        assertTrue(ex.getMessage().contains("Too many requests"));

        // Different IP gets its own independent bucket
        assertDoesNotThrow(() -> rateLimitService.checkApiRateLimit("10.10.0.2"));
    }

    @Test
    @DisplayName("Reconciliation rate limit allows 5 requests per 15m, then blocks the 6th")
    void checkReconciliationRateLimit_allowsFive_thenBlocksSixth() {
        String adminPhone = "0900000000";

        for (int i = 0; i < 5; i++) {
            assertDoesNotThrow(() -> rateLimitService.checkReconciliationRateLimit(adminPhone));
        }

        RateLimitExceededException ex = assertThrows(RateLimitExceededException.class,
                () -> rateLimitService.checkReconciliationRateLimit(adminPhone));
        assertTrue(ex.getMessage().contains("Too many manual reconciliation requests"));

        // Separate identifier remains independent
        assertDoesNotThrow(() -> rateLimitService.checkReconciliationRateLimit("0900000001"));
    }

    @Test
    @DisplayName("cleanupOldData clears login, API, and refresh buckets so subsequent requests succeed")
    void cleanupOldData_clearsBuckets_allowingFreshQuota() {
        config.getLogin().setRequests(1);
        config.getApi().setRequests(1);
        config.getRefresh().setRequests(1);

        rateLimitService.checkLoginRateLimit("0911111111");
        rateLimitService.checkApiRateLimit("10.20.0.1");
        rateLimitService.checkRefreshRateLimit("10.20.0.1");

        assertThrows(RateLimitExceededException.class, () -> rateLimitService.checkLoginRateLimit("0911111111"));
        assertThrows(RateLimitExceededException.class, () -> rateLimitService.checkApiRateLimit("10.20.0.1"));
        assertThrows(RateLimitExceededException.class, () -> rateLimitService.checkRefreshRateLimit("10.20.0.1"));

        rateLimitService.cleanupOldData();

        verify(loginAttemptRepository).deleteByAttemptedAtBefore(any(LocalDateTime.class));
        assertDoesNotThrow(() -> rateLimitService.checkLoginRateLimit("0911111111"));
        assertDoesNotThrow(() -> rateLimitService.checkApiRateLimit("10.20.0.1"));
        assertDoesNotThrow(() -> rateLimitService.checkRefreshRateLimit("10.20.0.1"));
    }

    @Test
    @DisplayName("RateLimitFilter returns HTTP 429 JSON when API quota is exhausted")
    void rateLimitFilter_returns429JsonWhenExceeded() throws Exception {
        config.getApi().setRequests(2);
        FilterChain chain = mock(FilterChain.class);

        for (int i = 0; i < 2; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/admin/students");
            req.setRemoteAddr("192.168.50.10");
            MockHttpServletResponse res = new MockHttpServletResponse();
            rateLimitFilter.doFilter(req, res, chain);
            assertEquals(200, res.getStatus());
        }
        verify(chain, times(2)).doFilter(any(), any());

        MockHttpServletRequest blockedReq = new MockHttpServletRequest("GET", "/api/admin/students");
        blockedReq.setRemoteAddr("192.168.50.10");
        MockHttpServletResponse blockedRes = new MockHttpServletResponse();
        rateLimitFilter.doFilter(blockedReq, blockedRes, chain);

        assertEquals(429, blockedRes.getStatus());
        assertEquals("application/json", blockedRes.getContentType());
        assertTrue(blockedRes.getContentAsString().contains("Too Many Requests"));
        verify(chain, times(2)).doFilter(any(), any());
    }

    @Test
    @DisplayName("RateLimitFilter skips general API bucket for webhook and login routes")
    void rateLimitFilter_skipsExemptRoutes() throws Exception {
        config.getApi().setRequests(1);
        FilterChain chain = mock(FilterChain.class);

        String[] exemptPaths = {
                "/api/auth/login",
                "/api/auth/parent-login",
                "/api/auth/refresh",
                "/api/payments/webhook/telebirr",
                "/api/payments/webhook/cbe",
                "/api/health"
        };

        for (String path : exemptPaths) {
            for (int attempt = 0; attempt < 3; attempt++) {
                MockHttpServletRequest req = new MockHttpServletRequest("POST", path);
                req.setRemoteAddr("192.168.50.99");
                MockHttpServletResponse res = new MockHttpServletResponse();
                rateLimitFilter.doFilter(req, res, chain);
                assertNotEquals(429, res.getStatus(), "Exempt path should bypass general API filter: " + path);
            }
        }
    }
}
