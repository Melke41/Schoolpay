package com.schoolpay;

import com.schoolpay.util.CookieUtil;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.http.ResponseCookie;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

class CookieUtilTest {

    private CookieUtil cookieUtil;

    @BeforeEach
    void setUp() {
        cookieUtil = new CookieUtil();
        ReflectionTestUtils.setField(cookieUtil, "secure", false);
        ReflectionTestUtils.setField(cookieUtil, "sameSite", "Lax");
        ReflectionTestUtils.setField(cookieUtil, "maxAgeSeconds", 604800);
    }

    @Test
    void createRefreshCookie_createsValidHttpOnlyCookie() {
        ResponseCookie cookie = cookieUtil.createRefreshCookie("test-refresh-token");

        assertNotNull(cookie);
        assertEquals("schoolpay_refresh", cookie.getName());
        assertEquals("test-refresh-token", cookie.getValue());
        assertTrue(cookie.isHttpOnly());
        assertFalse(cookie.isSecure());
        assertEquals("/api/auth", cookie.getPath());
        assertEquals(604800, cookie.getMaxAge().getSeconds());
        assertEquals("Lax", cookie.getSameSite());
    }

    @Test
    void createClearCookie_clearsImmediatelyWithZeroMaxAge() {
        ResponseCookie cookie = cookieUtil.createClearCookie();

        assertNotNull(cookie);
        assertEquals("schoolpay_refresh", cookie.getName());
        assertEquals("", cookie.getValue());
        assertEquals(0, cookie.getMaxAge().getSeconds());
        assertEquals("/api/auth", cookie.getPath());
        assertTrue(cookie.isHttpOnly());
    }

    @Test
    void extractFromRequest_extractsCookieSuccessfully() {
        HttpServletRequest request = Mockito.mock(HttpServletRequest.class);
        Cookie[] cookies = new Cookie[]{
                new Cookie("other_cookie", "123"),
                new Cookie("schoolpay_refresh", "secret-token-xyz")
        };
        when(request.getCookies()).thenReturn(cookies);

        String extracted = cookieUtil.extractFromRequest(request);
        assertEquals("secret-token-xyz", extracted);
    }

    @Test
    void extractFromRequest_returnsNullWhenCookiesNullOrMissing() {
        HttpServletRequest request = Mockito.mock(HttpServletRequest.class);
        when(request.getCookies()).thenReturn(null);

        assertNull(cookieUtil.extractFromRequest(request));

        Cookie[] otherCookies = new Cookie[]{ new Cookie("session", "abc") };
        when(request.getCookies()).thenReturn(otherCookies);
        assertNull(cookieUtil.extractFromRequest(request));
    }
}
