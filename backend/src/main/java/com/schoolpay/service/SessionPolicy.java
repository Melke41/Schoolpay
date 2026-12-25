package com.schoolpay.service;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class SessionPolicy {
    private final JdbcTemplate db;
    private final StaffFactor factor;

    public boolean active(UUID sid, Long id, String role, Long school, String phone, boolean interactive) {
        if (sid==null || id==null) return false;
        String conditions = """
                where session_key=? and user_id=? and user_role=? and school_id=? and user_phone=?
                and not is_revoked and expires_at>localtimestamp
                and (user_role<>'SCHOOL_ADMIN' or not exists (
                    select 1 from admins a where a.id=refresh_tokens.user_id and a.access_until<=clock_timestamp()))
                and session_started>now()-interval '12 hours'
                and last_activity>now()-interval '15 minutes'
                and (factor_verified or user_role='PARENT' or not ?)
                """;
        Object[] params = {sid,id,role,school,phone,factor.required()};
        if (interactive) return db.update("update refresh_tokens set last_activity=now() "+conditions,params)==1;
        return Boolean.TRUE.equals(db.queryForObject("select exists(select 1 from refresh_tokens "+conditions+")",
                Boolean.class,params));
    }

    public String profile(UUID key) {
        return db.queryForList("select staff_profile from refresh_tokens where session_key=? and not is_revoked",
                String.class,key).stream().findFirst().orElse("NONE");
    }

    public static boolean permitsSecurity(String profile,String method,String path) {
        if ("DIRECTOR".equals(profile) || "CASHIER".equals(profile) || "ACCOUNTANT".equals(profile)) return true;
        if (!"REGISTRAR".equals(profile) && !"AUDITOR".equals(profile)) return false;
        return switch(method) {
            case "GET" -> path.matches("/api/security/(sessions|overview|identity)");
            case "DELETE" -> path.matches("/api/security/sessions(/[0-9a-fA-F-]+)?");
            case "POST" -> path.equals("/api/security/identity");
            default -> false;
        };
    }

    public static boolean permits(String profile,String method,String path) {
        if ("DIRECTOR".equals(profile)) return true;
        if ("REGISTRAR".equals(profile)) {
            return switch(method) {
                case "GET" -> path.matches("/api/admin/(branding|students(/active|/[0-9]+)?)");
                case "POST" -> path.equals("/api/admin/students");
                case "PUT" -> path.matches("/api/admin/students/[0-9]+");
                default -> false;
            };
        }
        if ("AUDITOR".equals(profile)) {
            return "GET".equals(method) && path.matches("/api/admin/(branding|analytics|audit-logs(/payment/[0-9]+)?|reports/(daily-collections|monthly|annual|fee-summary|closes(/[0-9-]+)?))");
        }
        if (!"CASHIER".equals(profile) && !"ACCOUNTANT".equals(profile)) return false;
        if ("GET".equals(method)) {
            if (path.matches("/api/admin/(dashboard(/stats)?|branding|notifications(/.*)?|trial/status|subscription/current|students(/active|/[0-9]+(/fee-status)?)?|fees/active|payments(/.*)?|settings/payments|fee-settings)")) return true;
            if (path.matches("/api/admin/reports/(daily-collections|closes(/.*)?)")) return true;
            return "ACCOUNTANT".equals(profile) && path.matches("/api/admin/(analytics|reports/.*|fees|charges/.*)");
        }
        return "POST".equals(method) && (path.matches("/api/admin/payments/cash(/preview)?")
                || path.matches("/api/admin/reports/closes/[0-9-]+(/preview)?")
                || ("ACCOUNTANT".equals(profile) && path.matches("/api/admin/(fees|reports/closes/[0-9-]+/[0-9]+/approve)")));
    }
}
