package com.schoolpay.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CookieCsrfOriginFilterTest {

    private CookieCsrfOriginFilter filter;

    @BeforeEach
    void setUp() {
        CorsConfig corsConfig = new CorsConfig();
        ReflectionTestUtils.setField(corsConfig, "allowedOrigins",
                new String[]{"http://localhost:5173", "https://schoolpay.et"});
        filter = new CookieCsrfOriginFilter(corsConfig);
    }

    @Test
    @DisplayName("Blocks POST with schoolpay_refresh cookie and disallowed Origin (403)")
    void blocksCrossSiteOriginWithRefreshCookie() throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/refresh");
        req.setCookies(new Cookie("schoolpay_refresh", "some-refresh-token"));
        req.addHeader("Origin", "https://evil.example.com");
        MockHttpServletResponse res = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(req, res, chain);

        assertEquals(403, res.getStatus());
        assertTrue(res.getContentAsString().contains("Cross-site request blocked"));
        verify(chain, never()).doFilter(any(), any());
    }

    @Test
    @DisplayName("Blocks POST with schoolpay_refresh cookie and disallowed Referer (403)")
    void blocksCrossSiteRefererWithRefreshCookie() throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/logout");
        req.setCookies(new Cookie("schoolpay_refresh", "some-refresh-token"));
        req.addHeader("Referer", "https://attacker.test/phish.html");
        MockHttpServletResponse res = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(req, res, chain);

        assertEquals(403, res.getStatus());
        verify(chain, never()).doFilter(any(), any());
    }

    @Test
    @DisplayName("Blocks POST with schoolpay_refresh cookie when both Origin and Referer are missing (403)")
    void blocksMissingOriginAndRefererWithRefreshCookie() throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/refresh");
        req.setCookies(new Cookie("schoolpay_refresh", "some-refresh-token"));
        MockHttpServletResponse res = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(req, res, chain);

        assertEquals(403, res.getStatus());
        verify(chain, never()).doFilter(any(), any());
    }

    @Test
    @DisplayName("Allows POST with schoolpay_refresh cookie and allowed canonical or subdomain Origin")
    void allowsValidOriginWithRefreshCookie() throws Exception {
        String[] allowedOrigins = {
                "https://schoolpay.et",
                "https://app.schoolpay.et",
                "http://localhost:5173"
        };

        for (String origin : allowedOrigins) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/refresh");
            req.setCookies(new Cookie("schoolpay_refresh", "some-refresh-token"));
            req.addHeader("Origin", origin);
            MockHttpServletResponse res = new MockHttpServletResponse();
            FilterChain chain = mock(FilterChain.class);

            filter.doFilter(req, res, chain);

            assertEquals(200, res.getStatus(), "Expected allowed origin to pass: " + origin);
            verify(chain, times(1)).doFilter(req, res);
        }
    }

    @Test
    @DisplayName("Allows POST without schoolpay_refresh cookie even without Origin (e.g., mobile/API body refresh)")
    void allowsNonCookieRequestWithoutOrigin() throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/refresh");
        MockHttpServletResponse res = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(req, res, chain);

        assertEquals(200, res.getStatus());
        verify(chain, times(1)).doFilter(req, res);
    }

    @Test
    @DisplayName("Allows GET requests even with schoolpay_refresh cookie and no Origin")
    void allowsSafeGetMethod() throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/auth/refresh");
        req.setCookies(new Cookie("schoolpay_refresh", "some-refresh-token"));
        MockHttpServletResponse res = new MockHttpServletResponse();
        FilterChain chain = mock(FilterChain.class);

        filter.doFilter(req, res, chain);

        assertEquals(200, res.getStatus());
        verify(chain, times(1)).doFilter(req, res);
    }
}
