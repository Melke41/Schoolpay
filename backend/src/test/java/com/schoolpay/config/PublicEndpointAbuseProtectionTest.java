package com.schoolpay.config;

import com.schoolpay.repository.LoginAttemptRepository;
import com.schoolpay.service.RateLimitService;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PublicEndpointAbuseProtectionTest {

    private RateLimitFilter rateLimitFilter;
    private RateLimitConfig config;

    @BeforeEach
    void setUp() {
        config = new RateLimitConfig();
        config.getLogin().setRequests(5);
        config.getLogin().setWindowMinutes(15);
        config.getApi().setRequests(100);
        config.getApi().setWindowMinutes(1);
        config.getRefresh().setRequests(10);
        config.getRefresh().setWindowMinutes(1);

        RateLimitService rateLimitService = new RateLimitService();
        ReflectionTestUtils.setField(rateLimitService, "config", config);
        ReflectionTestUtils.setField(rateLimitService, "loginAttemptRepository", mock(LoginAttemptRepository.class));

        rateLimitFilter = new RateLimitFilter();
        ReflectionTestUtils.setField(rateLimitFilter, "rateLimitService", rateLimitService);
    }

    @Test
    @DisplayName("POST /api/register/school enforces dedicated 20 req/1m per-IP rate limit")
    void schoolRegistration_rateLimitedAfterTwentyRequests() throws Exception {
        FilterChain chain = mock(FilterChain.class);
        for (int i = 0; i < 20; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/register/school");
            req.setRemoteAddr("198.51.100.10");
            MockHttpServletResponse res = new MockHttpServletResponse();
            rateLimitFilter.doFilter(req, res, chain);
            assertEquals(200, res.getStatus());
        }

        MockHttpServletRequest blockedReq = new MockHttpServletRequest("POST", "/api/register/school");
        blockedReq.setRemoteAddr("198.51.100.10");
        MockHttpServletResponse blockedRes = new MockHttpServletResponse();
        rateLimitFilter.doFilter(blockedReq, blockedRes, chain);

        assertEquals(429, blockedRes.getStatus());
        assertTrue(blockedRes.getContentAsString().contains("Too many school registration attempts"));
        verify(chain, times(20)).doFilter(any(), any());
    }

    @Test
    @DisplayName("POST /api/auth/parent-login enforces per-IP rate limit to stop phone spraying")
    void authEndpoint_enforcesPerIpRateLimit() throws Exception {
        FilterChain chain = mock(FilterChain.class);
        for (int i = 0; i < 20; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/parent-login");
            req.setRemoteAddr("198.51.100.20");
            MockHttpServletResponse res = new MockHttpServletResponse();
            rateLimitFilter.doFilter(req, res, chain);
            assertEquals(200, res.getStatus());
        }

        MockHttpServletRequest blockedReq = new MockHttpServletRequest("POST", "/api/auth/parent-login");
        blockedReq.setRemoteAddr("198.51.100.20");
        MockHttpServletResponse blockedRes = new MockHttpServletResponse();
        rateLimitFilter.doFilter(blockedReq, blockedRes, chain);

        assertEquals(429, blockedRes.getStatus());
        verify(chain, times(20)).doFilter(any(), any());
    }

    @Test
    @DisplayName("Oversized non-multipart payload (> 64 KB) on public webhook or registration returns 413")
    void oversizedPublicPayload_returns413() throws Exception {
        String[] paths = {"/api/payments/webhook/chapa", "/api/register/school", "/api/auth/parent-register"};
        FilterChain chain = mock(FilterChain.class);

        for (String path : paths) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", path);
            req.setRemoteAddr("198.51.100.30");
            req.setContentType("application/json");
            req.setContent(new byte[(int) RateLimitFilter.MAX_PUBLIC_BODY_BYTES + 1]);
            MockHttpServletResponse res = new MockHttpServletResponse();

            rateLimitFilter.doFilter(req, res, chain);

            assertEquals(413, res.getStatus(), "Expected 413 for oversized payload on " + path);
            assertTrue(res.getContentAsString().contains("Payload Too Large"));
        }
        verify(chain, never()).doFilter(any(), any());
    }

    @Test
    @DisplayName("ProductionConfigValidator rejects payment.chapa.sandbox-mode=true in prod profile")
    void productionConfigValidator_rejectsChapaSandboxInProd() {
        ProductionConfigValidator validator = new ProductionConfigValidator();
        validator.setForceProdProfile(true);
        validator.setJwtSecret("a_very_strong_random_jwt_secret_key_for_schoolpay_production_64_chars_minimum");
        validator.setDbPassword("strong-db-password");
        validator.setCookieSecure(true);
        validator.setCookieSameSite("Lax");
        validator.setCorsAllowedOrigins("https://schoolpay.et");
        validator.setTelebirrSandbox(false);
        validator.setCbeSandbox(false);
        validator.setChapaSandbox(true);
        validator.setAtSandbox(false);
        validator.setSeedTestData(false);
        validator.setDdlAuto("validate");

        List<String> violations = validator.getViolations();
        assertTrue(violations.stream().anyMatch(v -> v.contains("CHAPA_SANDBOX")),
                "Expected CHAPA_SANDBOX violation, got: " + violations);
        assertThrows(IllegalStateException.class, validator::validate);
    }
}
