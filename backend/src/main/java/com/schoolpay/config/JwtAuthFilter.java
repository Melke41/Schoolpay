package com.schoolpay.config;

import com.schoolpay.service.SessionPolicy;

import com.schoolpay.util.JwtUtil;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Collections;
import java.util.List;

@Component
@RequiredArgsConstructor
public class JwtAuthFilter extends OncePerRequestFilter {

    private final com.schoolpay.service.SessionPolicy sessions;
    private final JwtUtil jwtUtil;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        String authHeader = request.getHeader("Authorization");
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            filterChain.doFilter(request, response);
            return;
        }

        String token = authHeader.substring(7);
        if (jwtUtil.validateToken(token)) {
            String phone = jwtUtil.extractPhone(token);
            Long schoolId = jwtUtil.extractSchoolId(token);
            String role = jwtUtil.extractRole(token);
            Long adminId = jwtUtil.extractAdminId(token);

            if (phone != null && SecurityContextHolder.getContext().getAuthentication() == null) {
                String key = jwtUtil.getClaims(token).get("sid",String.class);
                java.util.UUID sid = key==null ? null : java.util.UUID.fromString(key);
                if (!sessions.active(sid,adminId,role,schoolId,phone,
                        "SchoolPay-Active".equals(request.getHeader("X-Requested-With")))) {
                    filterChain.doFilter(request,response);
                    return;
                }
                request.setAttribute("schoolpay.sid",sid);
                request.setAttribute("schoolpay.id",adminId);
                request.setAttribute("schoolpay.role",role);
                request.setAttribute("schoolpay.school",schoolId);
                String path=request.getServletPath();
                if (path==null || path.isEmpty()) path=request.getRequestURI().substring(request.getContextPath().length());
                if ("PARENT".equals(role) && path.matches("/api/profile(/(password|name))?")) {
                    response.sendError(403,"Requires staff permissions");
                    return;
                }
                if ("SCHOOL_ADMIN".equals(role)) {
                    String profile=sessions.profile(sid);
                    request.setAttribute("schoolpay.profile",profile);
                    if ((path.startsWith("/api/admin/") && !SessionPolicy.permits(profile,request.getMethod(),path))
                            || (path.startsWith("/api/security/") && !SessionPolicy.permitsSecurity(profile,request.getMethod(),path))) {
                        response.sendError(403,"Requires additional staff permissions");
                        return;
                    }
                }
                List<SimpleGrantedAuthority> authorities = java.util.Arrays.asList(
                        new SimpleGrantedAuthority("ROLE_" + role),
                        new SimpleGrantedAuthority(role)
                );
                UsernamePasswordAuthenticationToken authentication = new UsernamePasswordAuthenticationToken(
                        phone,
                        null,
                        authorities
                );
                
                // Store phone, schoolId, role, adminId in details
                authentication.setDetails(new JwtAuthenticationDetails(phone, schoolId, role, adminId));
                
                SecurityContextHolder.getContext().setAuthentication(authentication);

                // MDC fields: requestId, schoolId, userId, role (NEVER phone, name, token)
                if (schoolId != null) {
                    org.slf4j.MDC.put("schoolId", String.valueOf(schoolId));
                }
                if (adminId != null) {
                    org.slf4j.MDC.put("userId", String.valueOf(adminId));
                }
                if (role != null) {
                    org.slf4j.MDC.put("role", role);
                }
            }
        }

        filterChain.doFilter(request, response);
    }
}
