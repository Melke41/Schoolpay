package com.schoolpay.util;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

@Component
public class CookieUtil {

    @Value("${app.cookie.secure:false}")
    private boolean secure;

    @Value("${app.cookie.same-site:Lax}")
    private String sameSite;

    @Value("${app.cookie.max-age-seconds:604800}")
    private int maxAgeSeconds;

    private static final String COOKIE_NAME = "schoolpay_refresh";

    public ResponseCookie createRefreshCookie(String refreshToken) {
        return ResponseCookie
            .from(COOKIE_NAME, refreshToken != null ? refreshToken : "")
            .httpOnly(true)      // JS cannot read
            .secure(secure)      // HTTPS only in prod
            .path("/api/auth")   // only sent to auth endpoints
            .maxAge(maxAgeSeconds)
            .sameSite(sameSite)  // CSRF protection
            .build();
    }

    public ResponseCookie createClearCookie() {
        // Cookie with maxAge=0 clears it
        return ResponseCookie
            .from(COOKIE_NAME, "")
            .httpOnly(true)
            .secure(secure)
            .path("/api/auth")
            .maxAge(0)           // delete immediately
            .sameSite(sameSite)
            .build();
    }

    public String extractFromRequest(HttpServletRequest request) {
        if (request == null || request.getCookies() == null) {
            return null;
        }

        for (Cookie cookie : request.getCookies()) {
            if (COOKIE_NAME.equals(cookie.getName())) {
                return cookie.getValue();
            }
        }
        return null;
    }
}
