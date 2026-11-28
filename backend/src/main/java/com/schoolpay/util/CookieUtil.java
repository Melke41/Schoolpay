package com.schoolpay.util;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

/**
 * Builds and extracts the {@code schoolpay_refresh} HttpOnly refresh-token cookie.
 *
 * <p>Cookie domain is intentionally omitted (host-only cookie bound to the API origin
 * and {@code /api/auth} path) so sibling subdomains cannot read or overwrite the refresh token.
 *
 * <p>SameSite semantics:
 * <ul>
 *   <li>{@code Lax} (default): works for same-site subdomains (e.g., {@code https://schoolpay.et}
 *       calling {@code https://api.schoolpay.et}) while blocking cross-site CSRF on POST refresh.</li>
 *   <li>{@code None}: required only if frontend and API live on different registrable sites
 *       (e.g., {@code *.vercel.app} calling {@code api.schoolpay.et} or {@code *.onrender.com});
 *       requires {@code app.cookie.secure=true} (HTTPS) or browsers reject the cookie.</li>
 * </ul>
 */
@Component
@Slf4j
public class CookieUtil {

    @Value("${app.cookie.secure:false}")
    private boolean secure;

    @Value("${app.cookie.same-site:Lax}")
    private String sameSite;

    @Value("${app.cookie.max-age-seconds:604800}")
    private int maxAgeSeconds;

    private static final String COOKIE_NAME = "schoolpay_refresh";

    public ResponseCookie createRefreshCookie(String refreshToken) {
        return buildCookie(refreshToken != null ? refreshToken : "", maxAgeSeconds);
    }

    public ResponseCookie createClearCookie() {
        return buildCookie("", 0);
    }

    private ResponseCookie buildCookie(String value, int maxAge) {
        String resolvedSameSite = resolveSameSite();
        if ("None".equalsIgnoreCase(resolvedSameSite) && !secure) {
            log.warn("Cookie configured with SameSite=None but secure=false; modern browsers reject insecure SameSite=None cookies");
        }
        return ResponseCookie
            .from(COOKIE_NAME, value)
            .httpOnly(true)      // JS cannot read
            .secure(secure)      // HTTPS only in prod
            .path("/api/auth")   // only sent to auth endpoints
            .maxAge(maxAge)
            .sameSite(resolvedSameSite)
            .build();
    }

    private String resolveSameSite() {
        if (sameSite == null || sameSite.isBlank()) {
            return "Lax";
        }
        String trimmed = sameSite.trim();
        if ("None".equalsIgnoreCase(trimmed)) {
            return "None";
        }
        if ("Strict".equalsIgnoreCase(trimmed)) {
            return "Strict";
        }
        return "Lax";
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
