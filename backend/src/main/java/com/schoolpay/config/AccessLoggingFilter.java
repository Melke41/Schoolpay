package com.schoolpay.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerMapping;

import java.io.IOException;

/**
 * Single access-log line per request:
 * method, route TEMPLATE (e.g. /api/admin/students/{id}, never raw IDs or query strings),
 * status, duration ms, requestId, schoolId.
 * Skips noisy health checks. Logs slow requests (>1500ms) at WARN.
 */
@Component
@Order(3)
@Slf4j
public class AccessLoggingFilter extends OncePerRequestFilter {

    private static final long SLOW_REQUEST_THRESHOLD_MS = 1500L;

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        String path = request.getRequestURI();
        if (isHealthCheck(path)) {
            filterChain.doFilter(request, response);
            return;
        }

        long startTime = System.currentTimeMillis();

        try {
            filterChain.doFilter(request, response);
        } finally {
            long durationMs = System.currentTimeMillis() - startTime;
            logAccess(request, response, durationMs);
        }
    }

    private void logAccess(HttpServletRequest request, HttpServletResponse response, long durationMs) {
        String method = request.getMethod();
        String routeTemplate = resolveRouteTemplate(request);
        int status = response.getStatus();

        String requestId = MDC.get("requestId");
        if (requestId == null || requestId.isBlank()) {
            requestId = response.getHeader("X-Request-Id");
        }
        String schoolId = MDC.get("schoolId");

        String formattedLog = String.format(
                "ACCESS method=%s route=%s status=%d durationMs=%d requestId=%s schoolId=%s",
                method,
                routeTemplate,
                status,
                durationMs,
                requestId != null ? requestId : "-",
                schoolId != null ? schoolId : "-"
        );

        if (durationMs > SLOW_REQUEST_THRESHOLD_MS) {
            log.warn("SLOW_REQUEST: {}", formattedLog);
        } else {
            log.info("{}", formattedLog);
        }
    }

    private String resolveRouteTemplate(HttpServletRequest request) {
        Object patternAttr = request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
        if (patternAttr != null) {
            return patternAttr.toString();
        }

        // Fallback: sanitize path replacing numeric IDs with {id} and UUIDs with {uuid}
        String uri = request.getRequestURI();
        return uri.replaceAll("/\\d+", "/{id}")
                  .replaceAll("/[a-f0-9-]{36}", "/{uuid}");
    }

    private boolean isHealthCheck(String path) {
        return path.equals("/api/health") ||
               path.equals("/health") ||
               path.equals("/actuator/health");
    }
}
