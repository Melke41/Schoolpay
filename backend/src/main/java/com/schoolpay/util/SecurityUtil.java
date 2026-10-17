package com.schoolpay.util;

import com.schoolpay.config.JwtAuthenticationDetails;
import com.schoolpay.exception.UnauthorizedException;
import jakarta.annotation.PostConstruct;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.School;
import com.schoolpay.repository.SchoolRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.Map;

@Component
public class SecurityUtil {

    @Autowired(required = false)
    private SchoolRepository schoolRepository;

    public void checkSchoolSubscription(Long schoolId) {
        if (schoolRepository == null || schoolId == null) {
            return;
        }
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        // Allow TRIAL schools always
        if ("TRIAL".equalsIgnoreCase(school.getSubscriptionStatus())) {
            return;
        }

        // Block INACTIVE schools
        if ("INACTIVE".equalsIgnoreCase(school.getSubscriptionStatus())) {
            throw new RuntimeException(
                    "School subscription is inactive. Please contact SchoolPay support.");
        }

        // Check expiry date
        if (school.getSubscriptionEndDate() != null &&
                school.getSubscriptionEndDate().isBefore(LocalDate.now())) {
            throw new RuntimeException(
                    "School subscription has expired. Please renew your subscription.");
        }
    }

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
            return "unknown";
        }
        return auth.getName() != null ? auth.getName() : "unknown";
    }
}
