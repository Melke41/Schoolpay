package com.schoolpay.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Component
@Order(2)
public class PermissionsPolicyFilter extends OncePerRequestFilter {

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain)
            throws ServletException, IOException {

        // Restrict browser features
        response.setHeader(
            "Permissions-Policy",
            "camera=(), microphone=(), " +
            "geolocation=(), payment=(), " +
            "usb=(), bluetooth=()");

        // Additional security headers
        response.setHeader(
            "X-Content-Type-Options", 
            "nosniff");
        
        response.setHeader(
            "X-Frame-Options", 
            "DENY");
        
        response.setHeader(
            "Cache-Control",
            "no-store, no-cache, must-revalidate");

        filterChain.doFilter(request, response);
    }
}
