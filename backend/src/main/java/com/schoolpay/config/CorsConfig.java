package com.schoolpay.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;

@Configuration
public class CorsConfig {

    @Value("${app.cors.allowed-origins:http://localhost:5173,http://localhost:5174}")
    private String[] allowedOrigins;

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = 
            new CorsConfiguration();

        // Use env var for production origins
        // In production set:
        // APP_CORS_ALLOWED_ORIGINS=https://schoolpay.et
        configuration.setAllowedOrigins(
            Arrays.asList(allowedOrigins));

        // Also allow localhost for development
        configuration.setAllowedOriginPatterns(
            Arrays.asList(
                "http://localhost:*",
                "http://127.0.0.1:*"
            ));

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
            "X-Forwarded-For"
        ));

        // Expose these headers to the browser
        configuration.setExposedHeaders(Arrays.asList(
            "Content-Disposition",
            "X-Rate-Limit-Remaining"
        ));

        configuration.setAllowCredentials(true);
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = 
            new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration(
            "/**", configuration);
        return source;
    }
}
