package com.schoolpay.config;

import com.schoolpay.service.ParentService;
import lombok.RequiredArgsConstructor;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** Runs inside the transaction advice (order 0). Never carry a school across pooled connections. */
@Aspect
@Component
@Order(1)
@RequiredArgsConstructor
@ConditionalOnProperty(name="app.rls.enabled",havingValue="true")
public class TenantSessionAspect {
    private final JdbcTemplate db;

    @Around("within(com.schoolpay.service..*) && (@annotation(org.springframework.transaction.annotation.Transactional) || @within(org.springframework.transaction.annotation.Transactional))")
    public Object configureRlsSession(ProceedingJoinPoint call) throws Throwable {
        var auth=SecurityContextHolder.getContext().getAuthentication();
        if (auth!=null && auth.getDetails() instanceof JwtAuthenticationDetails details
                && "SCHOOL_ADMIN".equals(details.getRole())) {
            restrict(db,details.getSchoolId());
        } else if (auth!=null && auth.getDetails() instanceof JwtAuthenticationDetails guardian
                && "PARENT".equals(guardian.getRole()) && call.getTarget() instanceof ParentService
                && TransactionSynchronizationManager.isCurrentTransactionReadOnly()) {
            restrictGuardian(db,guardian.getAdminId());
        }
        return call.proceed();
    }

    public static void restrictGuardian(JdbcTemplate db,Long guardian) {
        if (guardian==null || guardian<=0 || !TransactionSynchronizationManager.isActualTransactionActive())
            throw new IllegalStateException("Missing guardian transaction");
        db.execute("SET LOCAL ROLE schoolpay_guardian");
        db.queryForObject("select set_config('app.current_guardian_id',?,true)",String.class,guardian.toString());
        db.queryForObject("select set_config('app.current_school_id','',true)",String.class);
        db.queryForObject("select set_config('app.bypass_rls','off',true)",String.class);
    }

    public static void restrict(JdbcTemplate db,Long school) {
        if (school==null || school<=0 || !TransactionSynchronizationManager.isActualTransactionActive())
            throw new IllegalStateException("Missing school transaction");
        db.execute("SET LOCAL ROLE schoolpay_app");
        db.queryForObject("select set_config('app.current_guardian_id','',true)",String.class);
        db.queryForObject("select set_config('app.current_school_id',?,true)",String.class,school.toString());
        db.queryForObject("select set_config('app.bypass_rls','off',true)",String.class);
    }
}
