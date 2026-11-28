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

    private static final Set<String> EXACT_SKIP_PATHS = Set.of(
        "/api/auth/login",
        "/api/auth/parent-login",
        "/api/auth/parent-register",
        "/api/auth/refresh",
        "/api/health",
        "/health",
        "/actuator/health",
        "/api/admin/subscription/payment/webhook"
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

        // Skip general API bucket for endpoints that enforce dedicated rate limits or health/webhook callbacks
        if (shouldSkipRateLimit(path)) {
            filterChain.doFilter(request, response);
            return;
        }

        try {
            String identifier = getClientIp(request);

            // Only catch RateLimitExceededException from the limiter itself; never swallow downstream filter exceptions as 429
            try {
                if (rateLimitService != null) {
                    rateLimitService.checkApiRateLimit(identifier);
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
        return EXACT_SKIP_PATHS.contains(path)
            || path.startsWith("/api/payments/webhook/")
            || path.startsWith("/api/payments/sandbox/confirm/")
            || path.startsWith("/api/admin/subscription/payment/sandbox/confirm/");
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
