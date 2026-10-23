package com.schoolpay.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * RequestIdFilter runs earliest in the filter chain before RateLimitFilter.
 * Ensures every incoming HTTP request has a clean, safe X-Request-Id in MDC and response headers.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RequestIdFilter extends OncePerRequestFilter {

    public static final String REQUEST_ID_HEADER = "X-Request-Id";
    public static final String MDC_KEY_REQUEST_ID = "requestId";

    // Safe pattern: 1-64 alphanumeric characters with dashes or underscores
    private static final Pattern SAFE_REQUEST_ID_PATTERN = Pattern.compile("^[a-zA-Z0-9_-]{1,64}$");

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        String incomingRequestId = request.getHeader(REQUEST_ID_HEADER);
        String validRequestId;

        if (incomingRequestId != null && SAFE_REQUEST_ID_PATTERN.matcher(incomingRequestId.trim()).matches()) {
            validRequestId = incomingRequestId.trim();
        } else {
            validRequestId = UUID.randomUUID().toString();
        }

        MDC.put(MDC_KEY_REQUEST_ID, validRequestId);
        response.setHeader(REQUEST_ID_HEADER, validRequestId);

        try {
            filterChain.doFilter(request, response);
        } finally {
            MDC.clear();
        }
    }
}
