package com.schoolpay.config;

import jakarta.servlet.http.HttpServletResponse;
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
    private final CookieCsrfOriginFilter cookieCsrfOriginFilter;

    public SecurityConfig(JwtAuthFilter jwtAuthFilter, TenantFilter tenantFilter, CookieCsrfOriginFilter cookieCsrfOriginFilter) {
        this.jwtAuthFilter = jwtAuthFilter;
        this.tenantFilter = tenantFilter;
        this.cookieCsrfOriginFilter = cookieCsrfOriginFilter;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
            .cors(Customizer.withDefaults())
            // Stateless Bearer JWT API; cookie-authenticated endpoints (/api/auth/refresh, /logout) are protected by SameSite + CookieCsrfOriginFilter
            .csrf(csrf -> csrf.disable())
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(HttpMethod.POST, "/api/auth/login", "/api/auth/parent-login", "/api/auth/parent-register", "/api/auth/refresh").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/register/school").permitAll()
                .requestMatchers("/api/reference/**").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/auth/logout").authenticated()
                // Webhooks verify gateway signatures; sandbox endpoints fail closed (404) when sandbox-mode=false in prod
                .requestMatchers(HttpMethod.POST,
                    "/api/payments/webhook/chapa",
                    "/api/payments/webhook/telebirr",
                    "/api/payments/webhook/cbe",
                    "/api/payments/sandbox/confirm/**",
                    "/api/payments/sandbox/confirm/chapa/**",
                    "/api/payments/sandbox/confirm/cbe/**",
                    "/api/admin/subscription/payment/webhook",
                    "/api/admin/subscription/payment/sandbox/confirm/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/actuator/health", "/actuator/health/readiness", "/actuator/health/liveness").permitAll()
                .requestMatchers("/actuator/**").hasAnyAuthority(SUPER_ADMIN, "ROLE_" + SUPER_ADMIN)
                .requestMatchers(HttpMethod.GET, "/api/health", "/health").permitAll()
                .requestMatchers("/api/health/detailed", "/health/detailed", "/api/api/health/detailed").hasAnyAuthority(SUPER_ADMIN, "ROLE_" + SUPER_ADMIN)
                .requestMatchers("/api/profile/**").authenticated()
                .requestMatchers("/api/superadmin/**").hasAnyAuthority(SUPER_ADMIN, "ROLE_" + SUPER_ADMIN)
                .requestMatchers("/api/admin/**").hasAnyRole(SCHOOL_ADMIN, SUPER_ADMIN)
                .requestMatchers("/api/parent/**").hasAnyAuthority(PARENT, "ROLE_" + PARENT, SUPER_ADMIN, "ROLE_" + SUPER_ADMIN)
                .requestMatchers("/api/payments/**").hasAnyAuthority(PARENT, "ROLE_" + PARENT, SUPER_ADMIN, "ROLE_" + SUPER_ADMIN)
                .requestMatchers("/api/security/**").authenticated()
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
            .addFilterBefore(cookieCsrfOriginFilter, JwtAuthFilter.class)
            .addFilterAfter(tenantFilter, JwtAuthFilter.class)
            .headers(headers -> headers
                // Prevent clickjacking
                .frameOptions(frame -> frame.deny())
                // XSS Protection (CSP handles this modern standard)
                .xssProtection(xss -> xss.disable())
                // Restrictive CSP for JSON API responses (frontend SPA serves its own CSP)
                .contentSecurityPolicy(csp -> csp
                    .policyDirectives(
                        "default-src 'none'; " +
                        "frame-ancestors 'none'; " +
                        "base-uri 'none'; " +
                        "form-action 'none'"))
                // HSTS — force HTTPS
                .httpStrictTransportSecurity(hsts -> hsts
                    .includeSubDomains(true)
                    .maxAgeInSeconds(31536000))
                // Prevent MIME sniffing
                .contentTypeOptions(Customizer.withDefaults())
                // Referrer Policy
                .referrerPolicy(referrer -> referrer
                    .policy(org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
                // Restrict browser features on API responses
                .permissionsPolicyHeader(permissions -> permissions
                    .policy("camera=(), microphone=(), geolocation=()"))
            );

        return http.build();
    }
}
