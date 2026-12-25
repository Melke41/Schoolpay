package com.schoolpay.config;

import com.schoolpay.exception.RateLimitExceededException;
import com.schoolpay.service.RateLimitService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Set;

@Component
@Order(1)
public class RateLimitFilter extends OncePerRequestFilter {

    private static final int MAX_IP_LENGTH = 64;
    static final long MAX_PUBLIC_BODY_BYTES = 65_536L; // 64 KB for public JSON/webhook payloads

    private static final Set<String> HEALTH_AND_REFRESH_PATHS = Set.of(
        "/api/auth/refresh",
        "/api/health",
        "/health",
        "/actuator/health",
        "/actuator/health/readiness",
        "/actuator/health/liveness"
    );

    private static final Set<String> AUTH_IP_PATHS = Set.of(
        "/api/auth/login",
        "/api/auth/parent-login",
        "/api/auth/parent-register"
    );

    @Autowired
    private RateLimitService rateLimitService;

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain)
            throws ServletException, IOException {

        String path = request.getRequestURI();

        // Enforce 64 KB body size cap on public JSON/webhook endpoints (non-multipart)
        if (isPublicPayloadLimitedPath(path) && isPayloadTooLarge(request)) {
            response.setStatus(413);
            response.setContentType("application/json");
            String reqId = org.slf4j.MDC.get("requestId");
            String safeReqId = escapeJson(reqId != null ? reqId : "");
            response.getWriter().write(
                "{\"error\":\"Payload Too Large\"," +
                "\"message\":\"Request body exceeds maximum allowed size\"," +
                "\"requestId\":\"" + safeReqId + "\"}"
            );
            return;
        }

        // Skip general API bucket for health/refresh/sandbox endpoints
        if (shouldSkipRateLimit(path)) {
            filterChain.doFilter(request, response);
            return;
        }

        try {
            String identifier = getClientIp(request);

            // Only catch RateLimitExceededException from the limiter itself; never swallow downstream filter exceptions as 429
            try {
                if (rateLimitService != null) {
                    if ("/api/register/school".equals(path)) {
                        rateLimitService.checkSchoolRegistrationRateLimit(identifier);
                    } else if (isWebhookPath(path)) {
                        rateLimitService.checkWebhookRateLimit(identifier);
                    } else if (AUTH_IP_PATHS.contains(path)) {
                        rateLimitService.checkAuthIpRateLimit(identifier);
                    } else {
                        rateLimitService.checkApiRateLimit(identifier);
                    }
                }
            } catch (RateLimitExceededException e) {
                response.setStatus(429);
                response.setContentType("application/json");
                String reqId = org.slf4j.MDC.get("requestId");
                String safeMsg = escapeJson(e.getMessage());
                String safeReqId = escapeJson(reqId != null ? reqId : "");
                response.getWriter().write(
                    "{\"error\":\"Too Many Requests\"," +
                    "\"message\":\"" + safeMsg + "\"," +
                    "\"requestId\":\"" + safeReqId + "\"}"
                );
                return;
            }

            filterChain.doFilter(request, response);
        } finally {
            com.schoolpay.util.TenantContext.clear();
        }
    }

    private static boolean shouldSkipRateLimit(String path) {
        if (path == null) {
            return false;
        }
        return HEALTH_AND_REFRESH_PATHS.contains(path)
            || path.startsWith("/api/payments/sandbox/confirm/")
            || path.startsWith("/api/admin/subscription/payment/sandbox/confirm/");
    }

    private static boolean isWebhookPath(String path) {
        return path != null && (path.startsWith("/api/payments/webhook/")
            || "/api/admin/subscription/payment/webhook".equals(path));
    }

    private static boolean isPublicPayloadLimitedPath(String path) {
        if (path == null) {
            return false;
        }
        return AUTH_IP_PATHS.contains(path)
            || "/api/auth/refresh".equals(path)
            || "/api/register/school".equals(path)
            || isWebhookPath(path);
    }

    private static boolean isPayloadTooLarge(HttpServletRequest request) {
        String contentType = request.getContentType();
        if (contentType != null && contentType.toLowerCase(java.util.Locale.ROOT).startsWith("multipart/")) {
            return false;
        }
        return request.getContentLengthLong() > MAX_PUBLIC_BODY_BYTES;
    }

    /**
     * Extracts client IP from X-Forwarded-For (first hop) or remoteAddr.
     * Note: relies on the upstream reverse proxy (Render/Nginx) to sanitize/append X-Forwarded-For.
     */
    private String getClientIp(HttpServletRequest request) {
        String xForwardedFor = request.getHeader("X-Forwarded-For");
        if (xForwardedFor != null && !xForwardedFor.isBlank()) {
            String candidate = xForwardedFor.split(",")[0].trim();
            if (!candidate.isEmpty()) {
                return candidate.length() > MAX_IP_LENGTH
                    ? candidate.substring(0, MAX_IP_LENGTH)
                    : candidate;
            }
        }
        String remoteAddr = request.getRemoteAddr();
        return remoteAddr != null ? remoteAddr : "unknown";
    }

    private static String escapeJson(String value) {
        if (value == null) {
            return "";
        }
        return value
            .replace("\\", "\\\\")
            .replace("\"", "\\\"")
            .replace("\r", "")
            .replace("\n", " ");
    }
}
