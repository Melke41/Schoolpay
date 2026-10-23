package com.schoolpay.config;

import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public static BCryptPasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    public static final String SUPER_ADMIN = "SUPER_ADMIN";
    public static final String SCHOOL_ADMIN = "SCHOOL_ADMIN";
    public static final String PARENT = "PARENT";

    private final JwtAuthFilter jwtAuthFilter;
    private final TenantFilter tenantFilter;

    public SecurityConfig(JwtAuthFilter jwtAuthFilter, TenantFilter tenantFilter) {
        this.jwtAuthFilter = jwtAuthFilter;
        this.tenantFilter = tenantFilter;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
            .cors(Customizer.withDefaults())
            .csrf(csrf -> csrf.disable())
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(HttpMethod.POST, "/api/auth/login", "/api/auth/parent-login", "/api/auth/parent-register", "/api/auth/refresh").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/register/school").permitAll()
                .requestMatchers("/api/reference/**").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/auth/logout").authenticated()
                .requestMatchers(HttpMethod.POST,
                    "/api/payments/webhook/telebirr",
                    "/api/payments/webhook/cbe",
                    "/api/payments/sandbox/confirm/**",
                    "/api/payments/sandbox/confirm/cbe/**",
                    "/api/admin/subscription/payment/webhook",
                    "/api/admin/subscription/payment/sandbox/confirm/**").permitAll()
                .requestMatchers("/actuator/health").permitAll()
                .requestMatchers("/actuator/**").hasAnyAuthority(SUPER_ADMIN, "ROLE_" + SUPER_ADMIN)
                .requestMatchers(HttpMethod.GET, "/api/health", "/health").permitAll()
                .requestMatchers("/api/health/detailed", "/health/detailed", "/api/api/health/detailed").hasAnyAuthority(SUPER_ADMIN, "ROLE_" + SUPER_ADMIN)
                .requestMatchers("/api/profile/**").authenticated()
                .requestMatchers("/api/superadmin/**").hasAnyAuthority(SUPER_ADMIN, "ROLE_" + SUPER_ADMIN)
                .requestMatchers("/api/admin/**").hasAnyRole(SCHOOL_ADMIN, SUPER_ADMIN)
                .requestMatchers("/api/parent/**").hasAnyAuthority(PARENT, "ROLE_" + PARENT, SUPER_ADMIN, "ROLE_" + SUPER_ADMIN)
                .requestMatchers("/api/payments/**").hasAnyAuthority(PARENT, "ROLE_" + PARENT, SUPER_ADMIN, "ROLE_" + SUPER_ADMIN)
                .anyRequest().hasAnyAuthority(SUPER_ADMIN, "ROLE_" + SUPER_ADMIN)
            )
            .exceptionHandling(exceptions -> exceptions
                .authenticationEntryPoint((request, response, authException) -> {
                    response.setContentType("application/json");
                    response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                    String reqId = org.slf4j.MDC.get("requestId");
                    response.getWriter().write(String.format(
                        "{\"error\": \"Unauthorized\", \"message\": \"Invalid or missing token\", \"requestId\": \"%s\"}",
                        reqId != null ? reqId : ""));
                })
                .accessDeniedHandler((request, response, accessDeniedException) -> {
                    response.setContentType("application/json");
                    response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                    String reqId = org.slf4j.MDC.get("requestId");
                    response.getWriter().write(String.format(
                        "{\"error\": \"Forbidden\", \"message\": \"You do not have access to this resource\", \"requestId\": \"%s\"}",
                        reqId != null ? reqId : ""));
                })
            )
            .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class)
            .addFilterAfter(tenantFilter, JwtAuthFilter.class)
            .headers(headers -> headers
                // Prevent clickjacking
                .frameOptions(frame -> frame.deny())
                // XSS Protection (CSP handles this modern standard)
                .xssProtection(xss -> xss.disable())
                // Content Security Policy
                .contentSecurityPolicy(csp -> csp
                    .policyDirectives(
                        "default-src 'self'; " +
                        "script-src 'self' 'unsafe-inline'; " +
                        "style-src 'self' 'unsafe-inline'; " +
                        "img-src 'self' data:; " +
                        "font-src 'self'; " +
                        "connect-src 'self' " +
                        "http://localhost:8080 " +
                        "https://*.supabase.co " +
                        "https://*.ingest.sentry.io " +
                        "https://*.ingest.us.sentry.io " +
                        "https://*.sentry.io; " +
                        "frame-ancestors 'none'"))
                // HSTS — force HTTPS
                .httpStrictTransportSecurity(hsts -> hsts
                    .includeSubDomains(true)
                    .maxAgeInSeconds(31536000))
                // Prevent MIME sniffing
                .contentTypeOptions(Customizer.withDefaults())
                // Referrer Policy
                .referrerPolicy(referrer -> referrer
                    .policy(org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
            );

        return http.build();
    }
}
