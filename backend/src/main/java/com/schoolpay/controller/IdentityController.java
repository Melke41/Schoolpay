package com.schoolpay.controller;

import com.schoolpay.exception.ConflictException;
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
import java.security.SecureRandom;
import java.util.*;

@RestController
@RequestMapping("/api/security/identity")
@RequiredArgsConstructor
public class IdentityController {
    private final JdbcTemplate db;
    private final BCryptPasswordEncoder encoder;
    private final RateLimitService limits;
    private final StaffFactor factors;
    private final HttpServletRequest request;

    private Long actor(){ return (Long)request.getAttribute("schoolpay.id"); }
    private String role(){ return (String)request.getAttribute("schoolpay.role"); }

    @GetMapping
    public Map<String,Object> history(){
        boolean staff=!"PARENT".equals(role());
        var entries=db.queryForList("""
                select device,session_started,max(last_activity) as last_activity,factor_verified from refresh_tokens
                where user_id=? and user_role=? and session_key is not null
                group by session_key,session_started,device,factor_verified order by session_started desc limit 10
                """,actor(),role());
        return Map.of("recent",entries,"enrolled",staff && Boolean.TRUE.equals(db.queryForObject(
                "select exists(select 1 from staff_factors where admin_id=? and confirmed)",Boolean.class,actor())));
    }

    public record Proof(@NotBlank @Size(max=128) String password,@Size(max=40) String code,@Size(max=6) String confirmation) {
        @Override public String toString(){return "Identity proof";}
    }

    @PostMapping
    @Transactional
    public StaffFactor.Check change(@Valid @RequestBody Proof proof) {
        boolean guardian="PARENT".equals(role());
        long id=actor();
        UUID sid=(UUID)request.getAttribute("schoolpay.sid");
        limits.checkLoginRateLimit("identity-"+role()+"-"+id);
        List<String> hashes=guardian
            ? db.queryForList("select pin_hash from parents where id=? and is_active for update",String.class,id)
            : db.queryForList("select password_hash from admins where id=? and role=? and is_active for update",String.class,id,role());
        if (hashes.size()!=1 || !encoder.matches(proof.password(),hashes.get(0)) ||
                !Boolean.TRUE.equals(db.queryForObject("""
                        select exists(select 1 from refresh_tokens where user_id=? and user_role=?
                        and session_key=? and not is_revoked and expires_at>localtimestamp)
                        """,Boolean.class,id,role(),sid)))
            throw new ConflictException("Please check your credentials.");
        if (!guardian) {
            try {return factors.replace(id,sid,proof.code(),proof.confirmation());}
            catch (com.schoolpay.exception.UnauthorizedException ex) {throw new ConflictException("Use a fresh code.");}
        }
        byte[] raw=new byte[16];
        new SecureRandom().nextBytes(raw);
        String code=HexFormat.of().withUpperCase().formatHex(raw);
        db.update("""
                insert into guardian_recovery(parent_id,code_digest,expires_at) values(?,?,now()+interval '180 days')
                on conflict(parent_id) do update set code_digest=excluded.code_digest,expires_at=excluded.expires_at
                """,id,StaffFactor.digest(code));
        return new StaffFactor.Check(null,null,List.of(code));
    }
}
