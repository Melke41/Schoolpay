package com.schoolpay.util;

import com.schoolpay.config.JwtAuthenticationDetails;
import com.schoolpay.exception.UnauthorizedException;
import jakarta.annotation.PostConstruct;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
public class SecurityUtil {

    public Long getCurrentSchoolId() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || auth.getDetails() == null) {
            throw new UnauthorizedException("Not authenticated");
        }

        if (auth.getDetails() instanceof JwtAuthenticationDetails details) {
            return details.getSchoolId();
        }

        if (auth.getDetails() instanceof Map<?, ?> detailsMap) {
            Object schoolId = detailsMap.get("schoolId");
            if (schoolId instanceof Number number) {
                return number.longValue();
            }
        }

        throw new UnauthorizedException("Not authenticated");
    }

    public Long getCurrentAdminId() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || auth.getDetails() == null) {
            throw new UnauthorizedException("Not authenticated");
        }

        if (auth.getDetails() instanceof JwtAuthenticationDetails details) {
            return details.getAdminId();
        }

        if (auth.getDetails() instanceof Map<?, ?> detailsMap) {
            Object adminId = detailsMap.get("adminId");
            if (adminId == null) return null;
            if (adminId instanceof Number number) {
                return number.longValue();
            }
        }

        return null;
    }

    public Long getCurrentParentId() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || auth.getDetails() == null) {
            throw new UnauthorizedException("Not authenticated");
        }

        if (auth.getDetails() instanceof JwtAuthenticationDetails details) {
            return details.getAdminId();
        }

        if (auth.getDetails() instanceof Map<?, ?> detailsMap) {
            Object parentId = detailsMap.get("parentId");
            if (parentId == null) {
                parentId = detailsMap.get("adminId");
            }
            if (parentId == null) return null;
            if (parentId instanceof Number number) {
                return number.longValue();
            }
        }

        return null;
    }

    public String getCurrentRole() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || auth.getAuthorities() == null) {
            throw new UnauthorizedException("No role found");
        }
        return auth.getAuthorities().stream()
                .findFirst()
                .map(a -> a.getAuthority())
                .orElseThrow(() -> new UnauthorizedException("No role found"));
    }

    public String getCurrentPhone() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) {
            return null;
        }
        return auth.getName();
    }
}
