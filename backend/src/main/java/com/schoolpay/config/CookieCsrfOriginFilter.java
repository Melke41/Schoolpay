package com.schoolpay.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.net.URI;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Enforces Origin/Referer validation on state-changing requests that carry the
 * {@code schoolpay_refresh} cookie, providing defense-in-depth CSRF protection
 * even when {@code app.cookie.same-site=None} is configured for cross-site deployments.
 */
@Component
@Order(2)
public class CookieCsrfOriginFilter extends OncePerRequestFilter {

    private static final String REFRESH_COOKIE_NAME = "schoolpay_refresh";
    private static final Set<String> STATE_CHANGING_METHODS = Set.of("POST", "PUT", "PATCH", "DELETE");

    private final CorsConfig corsConfig;

    @Autowired
    public CookieCsrfOriginFilter(CorsConfig corsConfig) {
        this.corsConfig = corsConfig;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain)
            throws ServletException, IOException {

        if (!isStateChanging(request.getMethod()) || !hasRefreshCookie(request)) {
            filterChain.doFilter(request, response);
            return;
        }

        String requestOrigin = extractRequestOrigin(request);
        if (requestOrigin == null) {
            writeForbidden(response, "Missing Origin or Referer header for cookie-authenticated request");
            return;
        }

        List<String> allowedPatterns = corsConfig != null
                ? corsConfig.resolveAllowedOriginPatterns()
                : List.of("https://schoolpay.et", "https://*.schoolpay.et");

        if (!isOriginAllowed(requestOrigin, allowedPatterns)) {
            writeForbidden(response, "Cross-site request blocked");
            return;
        }

        filterChain.doFilter(request, response);
    }

    private static boolean isStateChanging(String method) {
        return method != null && STATE_CHANGING_METHODS.contains(method.toUpperCase(Locale.ROOT));
    }

    private static boolean hasRefreshCookie(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return false;
        }
        for (Cookie cookie : cookies) {
            if (REFRESH_COOKIE_NAME.equals(cookie.getName())
                    && cookie.getValue() != null
                    && !cookie.getValue().isBlank()) {
                return true;
            }
        }
        return false;
    }

    static String extractRequestOrigin(HttpServletRequest request) {
        String origin = request.getHeader("Origin");
        if (origin != null && !origin.isBlank() && !"null".equalsIgnoreCase(origin.trim())) {
            return normalizeOrigin(origin.trim());
        }

        String referer = request.getHeader("Referer");
        if (referer != null && !referer.isBlank()) {
            return normalizeOrigin(referer.trim());
        }

        return null;
    }

    static String normalizeOrigin(String urlOrOrigin) {
        try {
            URI uri = URI.create(urlOrOrigin);
            String scheme = uri.getScheme();
            String host = uri.getHost();
            if (scheme == null || host == null) {
                return null;
            }
            int port = uri.getPort();
            String normalizedScheme = scheme.toLowerCase(Locale.ROOT);
            String normalizedHost = host.toLowerCase(Locale.ROOT);
            return port >= 0
                    ? normalizedScheme + "://" + normalizedHost + ":" + port
                    : normalizedScheme + "://" + normalizedHost;
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    static boolean isOriginAllowed(String origin, List<String> allowedPatterns) {
        if (origin == null || allowedPatterns == null) {
            return false;
        }
        String normalizedOrigin = origin.toLowerCase(Locale.ROOT);
        for (String pattern : allowedPatterns) {
            if (pattern == null || pattern.isBlank()) {
                continue;
            }
            String normalizedPattern = pattern.trim().toLowerCase(Locale.ROOT);
            if (normalizedPattern.equals(normalizedOrigin)) {
                return true;
            }
            if (normalizedPattern.contains("*")) {
                String regex = "^" + Pattern.quote(normalizedPattern).replace("*", "\\E[^/]*\\Q") + "$";
                if (normalizedOrigin.matches(regex)) {
                    return true;
                }
            }
        }
        return false;
    }

    private static void writeForbidden(HttpServletResponse response, String message) throws IOException {
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType("application/json");
        String reqId = MDC.get("requestId");
        String safeReqId = reqId != null ? reqId.replace("\"", "\\\"") : "";
        String safeMsg = message.replace("\"", "\\\"");
        response.getWriter().write(String.format(
                "{\"error\":\"Forbidden\",\"message\":\"%s\",\"requestId\":\"%s\"}",
                safeMsg, safeReqId));
    }
}
