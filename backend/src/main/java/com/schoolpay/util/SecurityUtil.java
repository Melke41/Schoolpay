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
}
