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
        if ("REGISTRAR".equals(request.getAttribute("schoolpay.profile"))) return data;
        data.put("issues",db.queryForObject("select count(*) from receipt_notices where school_id=? and state in ('FAILED','UNCERTAIN')",Long.class,school));
        data.put("reviews",db.queryForList("""
                select r.id,r.payment_id,r.kind,r.principal,r.evidence,r.creator=? as mine,d.decision,d.evidence as decision_reference,
                       (r.payment_snapshot->>'amount')::numeric as original_principal,
                       r.payment_snapshot is distinct from to_jsonb(p) as stale,
                       p.recorded_by=? or (r.payment_snapshot->>'recorded_by')::bigint=? as recorder
                from correction_requests r left join correction_decisions d on d.request_id=r.id and d.school_id=r.school_id
                join payments p on p.id=r.payment_id and p.school_id=r.school_id
                where r.school_id=? order by (d.decision is null) desc,r.id desc
                """,actor(),actor(),actor(),school));
        if (director()) {
            data.put("failedDay",db.queryForObject("""
                    select count(*) from login_attempts l join admins a on a.phone=l.identifier
                    where a.school_id=? and l.attempt_type='ADMIN' and not l.success
                    and l.attempted_at>localtimestamp-interval '24 hours'
                    """,Long.class,school));
            data.put("members",db.queryForList("""
                    select a.id,a.name,a.staff_profile,a.access_until,a.id=? as mine,coalesce(f.confirmed,false) as enrolled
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
                    select actor,action,subject,evidence,occurred_at,previous_profile,access_until from security_events
                    where school_id=? order by id desc limit 30
                    """,school));
        }
        return data;
    }

    public record Change(@NotBlank @Pattern(regexp="DIRECTOR|ACCOUNTANT|CASHIER|AUDITOR|REGISTRAR|LIMIT_ACCESS|CLEAR_LIMIT|PAUSE_ACCESS|LINK|UNLINK|REFUND|CASH_REVERSAL|APPROVE|REJECT|REVOKE") String action,
                         @Positive long subject, @Min(1) @Max(90) Integer days, @Size(max=32) String phone,
                         @NotBlank @Pattern(regexp="[A-Za-z0-9_./-]{4,64}") String evidence,
                         @NotBlank @Size(max=128) String password,
                         @Positive @Digits(integer=17,fraction=2) BigDecimal principal) {
        @Override public String toString() { return "Security change"; }
    }

    @PostMapping("/changes")
    @Transactional
    public Map<String,String> change(@Valid @RequestBody Change change) {
        long school=scope();
        String action=change.action();
        long subject=change.subject();
        boolean initiating=Set.of("REFUND","CASH_REVERSAL").contains(action);
        boolean deciding=Set.of("APPROVE","REJECT").contains(action);
        Object profile=request.getAttribute("schoolpay.profile");
        require(director() || (initiating && "CASHIER".equals(profile))
                || ((initiating || deciding) && "ACCOUNTANT".equals(profile)));
        boolean assignment=Set.of("DIRECTOR","CASHIER","ACCOUNTANT","AUDITOR","REGISTRAR",
                "LIMIT_ACCESS","CLEAR_LIMIT","PAUSE_ACCESS").contains(action);
        if (assignment) {
            require(actor()!=subject);
            // Match AdminService's lock order. A confirmed director other than the target must remain.
            db.queryForObject("select id from schools where id=? for update",Long.class,school);
        }
        limits.checkLoginRateLimit("security-"+actor());
        var passwords=db.queryForList("""
                select password_hash from admins where id=? and school_id=? and role='SCHOOL_ADMIN'
                and staff_profile=? and is_active and (access_until is null or access_until>clock_timestamp()) for share
                """,String.class,actor(),school,request.getAttribute("schoolpay.profile"));
        require(passwords.size()==1 && encoder.matches(change.password(),passwords.get(0)));
        limits.clearStepUpFailures(actor());
        String previous=null;
        if (assignment) {
            var rows=db.queryForList("""
                    select staff_profile from admins where school_id=? and role='SCHOOL_ADMIN' and id=? and is_active
                    for update
                    """,String.class,school,subject);
            require(rows.size()==1);
            previous=rows.get(0);
            if ("DIRECTOR".equals(action)) {
                require(!"DIRECTOR".equals(previous));
                require(Boolean.TRUE.equals(db.queryForObject("select access_until is null from admins where id=?",Boolean.class,subject)));
                if (needsSecondDirector(school,change)) action="REQUEST_DIRECTOR";
            }
        }
        int changed=switch(action) {
            case "REQUEST_DIRECTOR" -> 1;
            case "LIMIT_ACCESS","PAUSE_ACCESS","CLEAR_LIMIT" -> {
                require(!"LIMIT_ACCESS".equals(action) || change.days()!=null);
                yield db.update("""
                        update admins set access_until=case when ?='CLEAR_LIMIT' then null
                          else clock_timestamp() + ? * interval '24 hours' end
                        where id=? and school_id=? and role='SCHOOL_ADMIN' and is_active and staff_profile<>'DIRECTOR'
                        and (?<>'CLEAR_LIMIT' or access_until is not null)
                        """,action,"LIMIT_ACCESS".equals(action)?change.days():0,subject,school,action);
            }
            case "DIRECTOR","ACCOUNTANT","CASHIER","AUDITOR","REGISTRAR" -> {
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
            case "APPROVE","REJECT" -> decideReview(school,change);
            default -> 0;
        };
        if (changed<1) throw new ConflictException("Check the record, staff assignment and review status.");
        db.update("""
                insert into security_events(school_id,actor,action,subject,evidence,previous_profile,access_until)
                values(?,?,?,?,?,?,(select access_until from admins where school_id=? and id=? and ?))
                """,school,actor(),action,subject,change.evidence(),previous,school,subject,assignment);
        return Map.of("action",action);
    }

    private boolean needsSecondDirector(long school,Change change) {
        // The sole director can bootstrap a second director. Subsequent promotions need two signers.
        if (db.queryForObject("""
                select count(*) from admins where school_id=? and is_active and role='SCHOOL_ADMIN'
                and staff_profile='DIRECTOR'
                """,Long.class,school)<2) return false;
        var pending=db.queryForList("""
                select e.actor,e.evidence from security_events e join admins a on a.id=e.actor and a.school_id=e.school_id
                where e.school_id=? and e.subject=? and e.action='REQUEST_DIRECTOR'
                  and a.is_active and a.role='SCHOOL_ADMIN' and a.staff_profile='DIRECTOR'
                  and e.occurred_at>clock_timestamp()-interval '24 hours'
                  and not exists(select 1 from security_events later where later.school_id=e.school_id
                    and later.subject=e.subject and later.previous_profile is not null and later.id>e.id)
                """,school,change.subject());
        if (pending.isEmpty()) return true;
        require(((Number)pending.get(0).get("actor")).longValue()!=actor()
                && change.evidence().equals(pending.get(0).get("evidence")));
        return false;
    }

    // Serialize requests and decisions on the same payment. Use a separate statement
    // after acquiring the lock so READ COMMITTED observes any preceding decision.
    private int createReview(long school,Change change) {
        var amounts=db.queryForList("""
                select amount from payments where id=? and school_id=? and status='PAID' and currency='ETB'
                and (payment_method='CASH')=? for update
                """,BigDecimal.class,change.subject(),school,"CASH_REVERSAL".equals(change.action()));
        if (amounts.isEmpty()) return 0;
        BigDecimal principal=change.principal()==null ? amounts.get(0) : change.principal();
        return db.update("""
                insert into correction_requests(school_id,payment_id,kind,principal,creator,evidence,payment_snapshot)
                select p.school_id,p.id,?,?,?,?,to_jsonb(p) from payments p
                where p.school_id=? and p.id=? and ? <= p.amount - (
                  select coalesce(sum(r.principal),0) from correction_requests r
                  join correction_decisions d on d.request_id=r.id and d.school_id=r.school_id
                  where r.school_id=p.school_id and r.payment_id=p.id and d.decision='APPROVE')
                and not exists (
                  select 1 from correction_requests r left join correction_decisions d
                  on d.request_id=r.id and d.school_id=r.school_id
                  where r.school_id=p.school_id and r.payment_id=p.id and
                    (d.decision is null or (d.decision='APPROVE' and
                     (r.evidence=? or r.payment_snapshot is distinct from to_jsonb(p)))))
                """,change.action(),principal,actor(),change.evidence(),school,change.subject(),principal,change.evidence());
    }

    private int decideReview(long school,Change change) {
        var locked=db.queryForList("""
                select p.id from correction_requests r join payments p
                  on p.school_id=r.school_id and p.id=r.payment_id
                where r.school_id=? and r.id=? and r.creator<>?
                  and p.recorded_by is distinct from ?
                  and (r.payment_snapshot->>'recorded_by')::bigint is distinct from ?
                for update of p
                """,Long.class,school,change.subject(),actor(),actor(),actor());
        if (locked.isEmpty()) return 0;
        return db.update("""
                insert into correction_decisions(request_id,school_id,creator,reviewer,decision,evidence)
                select r.id,r.school_id,r.creator,?,?,? from correction_requests r join payments p
                  on p.id=r.payment_id and p.school_id=r.school_id
                where r.school_id=? and r.id=? and (?='REJECT' or (
                  p.status='PAID' and p.currency='ETB' and (p.payment_method='CASH')=(r.kind='CASH_REVERSAL')
                  and r.payment_snapshot=to_jsonb(p) and r.principal <= p.amount - (
                    select coalesce(sum(a.principal),0) from correction_requests a
                    join correction_decisions d on d.request_id=a.id and d.school_id=a.school_id
                    where a.school_id=p.school_id and a.payment_id=p.id and d.decision='APPROVE')))
                on conflict do nothing
                """,actor(),change.action(),change.evidence(),school,change.subject(),change.action());
    }
}
