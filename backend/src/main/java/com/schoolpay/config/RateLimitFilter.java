package com.schoolpay.config;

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

@Component
@Order(1)
public class RateLimitFilter extends OncePerRequestFilter {

    @Autowired
    private RateLimitService rateLimitService;

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain)
            throws ServletException, IOException {

        String path = request.getRequestURI();
        
        // Skip rate limiting for public endpoints 
        // that have their own limits
        if (path.contains("/auth/login") ||
            path.contains("/auth/parent-login") ||
            path.contains("/auth/parent-register") ||
            path.contains("/auth/refresh") ||
            path.contains("/api/health") ||
            path.contains("/payments/webhook") ||
            path.contains("/sandbox/confirm")) {
            filterChain.doFilter(request, response);
            return;
        }

        try {
            // Get identifier (IP address for general API)
            String identifier = getClientIp(request);

            try {
                if (rateLimitService != null) {
                    rateLimitService.checkApiRateLimit(identifier);
                }
                filterChain.doFilter(request, response);
            } catch (RuntimeException e) {
                response.setStatus(429); // Too Many Requests
                response.setContentType("application/json");
                String reqId = org.slf4j.MDC.get("requestId");
                response.getWriter().write(
                    "{\"error\":\"Too Many Requests\"," +
                    "\"message\":\"" + e.getMessage() + "\"," +
                    "\"requestId\":\"" + (reqId != null ? reqId : "") + "\"}"
                );
            }
        } finally {
            com.schoolpay.util.TenantContext.clear();
        }
    }

    private String getClientIp(HttpServletRequest request) {
        String xForwardedFor = request.getHeader(
            "X-Forwarded-For");
        if (xForwardedFor != null && 
                !xForwardedFor.isEmpty()) {
            return xForwardedFor.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
