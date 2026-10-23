package com.schoolpay.annotation;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Marks a class or method that is explicitly authorized to perform unscoped,
 * cross-tenant database operations (e.g., SUPER_ADMIN system jobs, webhook
 * tenant resolution, parent cross-school student aggregations).
 *
 * <p>Enforced at build-time via ArchUnit architecture rules.</p>
 */
@Target({ElementType.TYPE, ElementType.METHOD})
@Retention(RetentionPolicy.RUNTIME)
@Documented
public @interface CrossTenantAccess {
    /**
     * Justification for why this operation requires cross-tenant access.
     */
    String reason() default "";
}
