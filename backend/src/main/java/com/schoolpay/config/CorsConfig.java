package com.schoolpay.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Configuration
@Slf4j
public class CorsConfig {

    private static final List<String> BASELINE_PROD_PATTERNS = List.of(
        "https://schoolpay.et",
        "https://*.schoolpay.et"
    );

    private static final List<String> LOCAL_DEV_PATTERNS = List.of(
        "http://localhost:*",
        "http://127.0.0.1:*"
    );

    @Value("${app.cors.allowed-origins:http://localhost:5173,http://localhost:5174}")
    private String[] allowedOrigins;

    @Autowired(required = false)
    private Environment environment;

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();

        // Use explicit allowedOriginPatterns (never blanket *.vercel.app or *) when allowCredentials=true
        configuration.setAllowedOriginPatterns(resolveAllowedOriginPatterns());

        configuration.setAllowedMethods(Arrays.asList(
            "GET", "POST", "PUT",
            "DELETE", "OPTIONS", "PATCH"
        ));

        configuration.setAllowedHeaders(Arrays.asList(
            "Authorization",
            "Content-Type",
            "Accept",
            "Origin",
            "X-Requested-With",
            "X-Forwarded-For",
            "X-Request-Id"
        ));

        // Expose these headers to the browser
        configuration.setExposedHeaders(Arrays.asList(
            "Content-Disposition",
            "X-Rate-Limit-Remaining",
            "X-Request-Id"
        ));

        configuration.setAllowCredentials(true);
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    /**
     * Resolves the effective allowed CORS origin patterns:
     * - Always includes canonical SchoolPay domains (https://schoolpay.et, https://*.schoolpay.et)
     * - Includes localhost/127.0.0.1 wildcard ports outside staging and production
     * - Merges explicit comma-separated origins from {@code app.cors.allowed-origins}
     * - Rejects overly broad multi-tenant wildcards (e.g. *, https://*.vercel.app)
     */
    public List<String> resolveAllowedOriginPatterns() {
        boolean isProd = environment != null && environment.acceptsProfiles(Profiles.of("prod", "staging"));
        Set<String> patterns = new LinkedHashSet<>(BASELINE_PROD_PATTERNS);

        if (!isProd) {
            patterns.addAll(LOCAL_DEV_PATTERNS);
        }

        if (allowedOrigins != null) {
            for (String rawOrigin : allowedOrigins) {
                if (rawOrigin == null) {
                    continue;
                }
                String origin = rawOrigin.trim();
                if (origin.isEmpty()) {
                    continue;
                }
                if (isOverlyBroadWildcard(origin)) {
                    log.warn("Rejected overly broad CORS origin pattern '{}' with allowCredentials=true", origin);
                    continue;
                }
                if (isProd && isLocalDevOrigin(origin)) {
                    continue;
                }
                patterns.add(origin);
            }
        }

        return new ArrayList<>(patterns);
    }

    static boolean isOverlyBroadWildcard(String originPattern) {
        if (originPattern == null) {
            return false;
        }
        String normalized = originPattern.trim().toLowerCase(Locale.ROOT);
        if ("*".equals(normalized)
                || "http://*".equals(normalized)
                || "https://*".equals(normalized)
                || "http://*:*".equals(normalized)
                || "https://*:*".equals(normalized)) {
            return true;
        }
        String host = normalized.replaceFirst("^https?://", "");
        int slashIdx = host.indexOf('/');
        if (slashIdx >= 0) {
            host = host.substring(0, slashIdx);
        }
        int colonIdx = host.indexOf(':');
        if (colonIdx >= 0) {
            host = host.substring(0, colonIdx);
        }
        return "*.vercel.app".equals(host)
                || "*.onrender.com".equals(host)
                || "*.netlify.app".equals(host)
                || "*.herokuapp.com".equals(host)
                || "*.up.railway.app".equals(host);
    }

    static boolean isLocalDevOrigin(String origin) {
        String normalized = origin.trim().toLowerCase(Locale.ROOT);
        return normalized.startsWith("http://localhost:")
                || "http://localhost".equals(normalized)
                || normalized.startsWith("http://127.0.0.1:")
                || "http://127.0.0.1".equals(normalized);
    }
}
