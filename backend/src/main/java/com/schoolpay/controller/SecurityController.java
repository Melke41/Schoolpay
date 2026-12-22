package com.schoolpay.controller;

import com.schoolpay.exception.ConflictException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.service.RateLimitService;
import com.schoolpay.service.StaffFactor;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.*;

@RestController
@RequestMapping("/api/security")
@RequiredArgsConstructor
public class SecurityController {
    private final JdbcTemplate db;
    private final BCryptPasswordEncoder encoder;
    private final RateLimitService limits;
    private final StaffFactor factors;
    private final HttpServletRequest request;

    private long actor() { return (Long)request.getAttribute("schoolpay.id"); }
    private String role() { return (String)request.getAttribute("schoolpay.role"); }
    private boolean director() { return "DIRECTOR".equals(request.getAttribute("schoolpay.profile")); }
    private static void require(boolean ok) {
        if (!ok) throw new TenantAccessException("This action requires additional permissions.");
    }

    // Called inside the controller transaction. Both settings expire on commit or rollback.
    private long scope() {
        require("SCHOOL_ADMIN".equals(role()));
        long school=(Long)request.getAttribute("schoolpay.school");
        require(school>0);
        com.schoolpay.config.TenantSessionAspect.restrict(db,school);
        return school;
    }

    @GetMapping("/sessions")
    public List<Map<String,Object>> sessions() {
        return db.queryForList("""
                select session_key as id,device,session_started,last_activity,factor_verified
                from refresh_tokens where user_id=? and user_role=? and not is_revoked
                and expires_at>localtimestamp and session_started>now()-interval '12 hours'
                and last_activity>now()-interval '15 minutes' order by last_activity desc
                """,actor(),role());
    }

    @DeleteMapping("/sessions/{id}")
    public void revoke(@PathVariable UUID id) {
        db.update("update refresh_tokens set is_revoked=true where user_id=? and user_role=? and session_key=? and not is_revoked",
                actor(),role(),id);
    }

    @DeleteMapping("/sessions")
    public void revokeAll() {
        db.update("update refresh_tokens set is_revoked=true where user_id=? and user_role=? and not is_revoked",actor(),role());
    }

    @GetMapping("/overview")
    @Transactional
    public Map<String,Object> overview() {
        require(!"PARENT".equals(role()));
        Map<String,Object> data=new LinkedHashMap<>();
        data.put("mfaRequired",factors.required());
        if ("SUPER_ADMIN".equals(role())) {
            data.put("failedDay",db.queryForObject("select count(*) from login_attempts where not success and attempted_at>localtimestamp-interval '24 hours'",Long.class));
            data.put("staff",db.queryForObject("select count(*) from admins where is_active",Long.class));
            data.put("enrolled",db.queryForObject("""
                    select count(*) from admins a join staff_factors f on a.id=f.admin_id where a.is_active and f.confirmed
                    """,Long.class));
            data.put("issues",db.queryForObject("select count(*) from receipt_notices where state in ('UNCERTAIN','FAILED')",Long.class));
            data.put("privilegedDatabase",db.queryForObject("""
                    select rolsuper or rolbypassrls or pg_has_role(current_user,
                    (select relowner from pg_class where oid='students'::regclass),'USAGE')
                    from pg_roles where rolname=current_user
                    """,Boolean.class));
            return data;
        }
        long school=scope();
        data.put("issues",db.queryForObject("select count(*) from receipt_notices where school_id=? and state in ('FAILED','UNCERTAIN')",Long.class,school));
        data.put("reviews",db.queryForList("""
                select r.id,r.payment_id,r.kind,r.principal,r.evidence,r.creator=? as mine,d.decision,d.evidence as decision_reference
                from correction_requests r left join correction_decisions d on d.request_id=r.id and d.school_id=r.school_id
                where r.school_id=? order by (d.decision is null) desc,r.id desc
                """,actor(),school));
        if (director()) {
            data.put("failedDay",db.queryForObject("""
                    select count(*) from login_attempts l join admins a on a.phone=l.identifier
                    where a.school_id=? and l.attempt_type='ADMIN' and not l.success
                    and l.attempted_at>localtimestamp-interval '24 hours'
                    """,Long.class,school));
            data.put("members",db.queryForList("""
                    select a.id,a.name,a.staff_profile,a.id=? as mine,coalesce(f.confirmed,false) as enrolled
                    from admins a left join staff_factors f on a.id=f.admin_id
                    where a.school_id=? and a.role='SCHOOL_ADMIN' and a.is_active order by a.name
                    """,actor(),school));
            data.put("rechecks",db.queryForList("""
                    select g.student_id from guardian_rechecks g join students s on s.id=g.student_id and s.school_id=g.school_id
                    where g.school_id=? and s.is_active and s.parent_id is null
                    and not exists(select 1 from security_events e where e.school_id=g.school_id
                      and e.subject=g.student_id and e.action in ('LINK','UNLINK'))
                    """,school));
            data.put("events",db.queryForList("""
                    select actor,action,subject,evidence,occurred_at from security_events
                    where school_id=? order by id desc limit 30
                    """,school));
        }
        return data;
    }

    public record Change(@NotBlank @Pattern(regexp="DIRECTOR|ACCOUNTANT|CASHIER|LINK|UNLINK|REFUND|CASH_REVERSAL|APPROVE|REJECT|REVOKE") String action,
                         @Positive long subject, @Size(max=32) String phone,
                         @NotBlank @Pattern(regexp="[A-Za-z0-9_./-]{4,64}") String evidence,
                         @NotBlank @Size(max=128) String password) {
        @Override public String toString() { return "Security change"; }
    }

    @PostMapping("/changes")
    @Transactional
    public void change(@Valid @RequestBody Change change) {
        long school=scope();
        String action=change.action();
        long subject=change.subject();
        boolean initiating=Set.of("REFUND","CASH_REVERSAL").contains(action);
        boolean deciding=Set.of("APPROVE","REJECT").contains(action);
        require(director() || initiating || (deciding && "ACCOUNTANT".equals(request.getAttribute("schoolpay.profile"))));
        limits.checkLoginRateLimit("security-"+actor());
        var passwords=db.queryForList("""
                select password_hash from admins where id=? and school_id=? and role='SCHOOL_ADMIN'
                and staff_profile=? and is_active for share
                """,String.class,actor(),school,request.getAttribute("schoolpay.profile"));
        require(passwords.size()==1 && encoder.matches(change.password(),passwords.get(0)));
        limits.clearStepUpFailures(actor());
        int changed=switch(action) {
            case "DIRECTOR","ACCOUNTANT","CASHIER" -> {
                require(actor()!=subject);
                yield db.update("""
                        update admins set staff_profile=? where id=? and school_id=? and role='SCHOOL_ADMIN'
                        and is_active and staff_profile<>?
                        """,action,subject,school,action);
            }
            case "REVOKE" -> db.update("""
                    update refresh_tokens set is_revoked=true where user_id=? and school_id=?
                    and user_role='SCHOOL_ADMIN' and not is_revoked
                    """,subject,school);
            case "LINK" -> db.update("""
                    update students s set parent_id=p.id from parents p where p.phone=? and p.is_active
                    and s.parent_phone=p.phone and s.school_id=? and s.id=? and s.is_active and s.parent_id is null
                    """,change.phone(),school,subject);
            case "UNLINK" -> db.update("update students set parent_id=null where id=? and school_id=? and parent_id is not null",subject,school);
            case "REFUND","CASH_REVERSAL" -> createReview(school,change);
            case "APPROVE","REJECT" -> db.update("""
                    insert into correction_decisions(request_id,school_id,creator,reviewer,decision,evidence)
                    select r.id,r.school_id,r.creator,?,?,? from correction_requests r join payments p
                    on p.id=r.payment_id and p.school_id=r.school_id
                    where r.school_id=? and r.id=? and r.creator<>? and
                    (?='REJECT' or (p.status='PAID' and p.amount=r.principal and p.recorded_by is distinct from ?))
                    on conflict do nothing
                    """,actor(),action,change.evidence(),school,subject,actor(),action,actor());
            default -> 0;
        };
        if (changed<1) throw new ConflictException("Check the record, staff assignment and review status.");
        db.update("insert into security_events(school_id,actor,action,subject,evidence) values(?,?,?,?,?)",
                school,actor(),action,subject,change.evidence());
    }

    private int createReview(long school,Change change) {
        var amounts=db.queryForList("""
                select amount from payments where id=? and school_id=? and status='PAID'
                and (payment_method='CASH')=? for update
                """,BigDecimal.class,change.subject(),school,"CASH_REVERSAL".equals(change.action()));
        if (amounts.isEmpty()) return 0;
        return db.update("""
                insert into correction_requests(school_id,payment_id,kind,principal,creator,evidence)
                select ?,?,?,?,?,? where not exists (
                  select 1 from correction_requests r left join correction_decisions d on d.request_id=r.id
                  where r.school_id=? and r.payment_id=? and d.decision is distinct from 'REJECT')
                """,school,change.subject(),change.action(),amounts.get(0),actor(),change.evidence(),school,change.subject());
    }
}
