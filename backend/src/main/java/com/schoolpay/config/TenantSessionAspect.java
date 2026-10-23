package com.schoolpay.config;

import com.schoolpay.util.TenantContext;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.extern.slf4j.Slf4j;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/**
 * Intercepts transactional boundaries to configure transaction-local PostgreSQL
 * session variables for Row-Level Security (RLS) enforcement.
 *
 * <p>Only activated when {@code app.rls.enabled=true}. Transaction-local setting
 * (3rd argument = true in set_config) ensures compatibility with connection pools.</p>
 */
@Aspect
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
@ConditionalOnProperty(name = "app.rls.enabled", havingValue = "true")
@Slf4j
public class TenantSessionAspect {

    @PersistenceContext
    private EntityManager entityManager;

    @Around("@annotation(org.springframework.transaction.annotation.Transactional) || within(@org.springframework.transaction.annotation.Transactional *)")
    public Object configureRlsSession(ProceedingJoinPoint joinPoint) throws Throwable {
        Long schoolId = TenantContext.getCurrentSchoolId();
        boolean isSuperAdmin = checkIsSuperAdmin();

        try {
            if (isSuperAdmin) {
                // Set transaction-local bypass (true = transaction local)
                entityManager.createNativeQuery("SELECT set_config('app.bypass_rls', 'on', true)").getSingleResult();
                log.trace("RLS transaction configured with bypass_rls=on for SUPER_ADMIN");
            } else if (schoolId != null) {
                // Set transaction-local current_school_id
                entityManager.createNativeQuery("SELECT set_config('app.current_school_id', :schoolId, true)")
                        .setParameter("schoolId", schoolId.toString())
                        .getSingleResult();
                log.trace("RLS transaction configured with current_school_id={}", schoolId);
            } else {
                // Clear setting or ensure fail-closed
                entityManager.createNativeQuery("SELECT set_config('app.current_school_id', '', true)").getSingleResult();
                entityManager.createNativeQuery("SELECT set_config('app.bypass_rls', 'off', true)").getSingleResult();
                log.trace("RLS transaction configured with empty school_id (fail-closed)");
            }
        } catch (Exception e) {
            log.warn("Could not set RLS session config: {}", e.getMessage());
        }

        return joinPoint.proceed();
    }

    private boolean checkIsSuperAdmin() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) return false;
        for (GrantedAuthority authority : auth.getAuthorities()) {
            if ("ROLE_SUPER_ADMIN".equals(authority.getAuthority())) {
                return true;
            }
        }
        return false;
    }
}
