package com.schoolpay.service;

import com.schoolpay.dto.TokenPair;
import com.schoolpay.exception.UnauthorizedException;
import com.schoolpay.model.RefreshToken;
import com.schoolpay.repository.RefreshTokenRepository;
import com.schoolpay.util.JwtUtil;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@Slf4j
public class RefreshTokenService {

    @Value("${jwt.refresh-expiration:604800000}")
    private Long refreshExpiration;

    @Autowired
    private RefreshTokenRepository refreshTokenRepository;

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired private org.springframework.jdbc.core.JdbcTemplate db;
    @Autowired private SessionPolicy sessions;

    @Transactional
    public RefreshToken issueStaff(com.schoolpay.model.Admin admin, Long schoolId) {
        var profile = db.queryForList("""
                select staff_profile from admins where id=? and is_active and phone=? and password_hash=?
                and role=? and coalesce(school_id,0)=? and (access_until is null or access_until>clock_timestamp()) for update
                """,String.class,admin.getId(),admin.getPhone(),admin.getPasswordHash(),admin.getRole(),schoolId);
        if (profile.isEmpty()) throw new UnauthorizedException("Please sign in again.");
        RefreshToken t = createRefreshToken(admin.getPhone(),admin.getRole(),schoolId,admin.getId());
        t.setStaffProfile(profile.get(0));
        t.setFactorVerified(Boolean.TRUE.equals(db.queryForObject(
                "select exists(select 1 from staff_factors where admin_id=? and confirmed)",Boolean.class,admin.getId())));
        return t;
    }

    @Transactional
    public RefreshToken createRefreshToken(
            String phone, String role, 
            Long schoolId, Long userId) {
        
        RefreshToken token = new RefreshToken();
        token.setIssuedValue(jwtUtil.generateRefreshToken());
        token.setToken(StaffFactor.digest(token.getIssuedValue()));
        token.setSessionKey(java.util.UUID.randomUUID());
        token.setSessionStarted(java.time.Instant.now());
        token.setLastActivity(token.getSessionStarted());
        token.setStaffProfile("CASHIER");
        String device = "Browser";
        if (org.springframework.web.context.request.RequestContextHolder.getRequestAttributes()
                instanceof org.springframework.web.context.request.ServletRequestAttributes attrs) {
            String agent = String.valueOf(attrs.getRequest().getHeader("User-Agent"));
            for (String label : List.of("Android","iPhone","iPad","Windows","Linux","Macintosh"))
                if (agent.contains(label)) { device=label; break; }
        }
        token.setDevice(device);
        token.setUserPhone(phone);
        token.setUserRole(role);
        token.setSchoolId(schoolId);
        token.setUserId(userId);
        token.setExpiresAt(LocalDateTime.now()
            .plusSeconds(refreshExpiration / 1000));
        token.setIsRevoked(false);

        return refreshTokenRepository.save(token);
    }

    public record Renewal(RefreshToken previous,TokenPair pair) {}

    @Transactional(noRollbackFor=UnauthorizedException.class)
    public Renewal renew(String raw,String expected) {
        var t=validateRefreshToken(raw);
        if (t.getSessionKey()==null || !t.getSessionKey().toString().equals(expected)
                || !sessions.active(t.getSessionKey(),t.getUserId(),t.getUserRole(),t.getSchoolId(),t.getUserPhone(),false))
            throw new UnauthorizedException("Please sign in again.");
        return new Renewal(t,rotateRefreshToken(t));
    }

    @Transactional(noRollbackFor=UnauthorizedException.class)
    public RefreshToken validateRefreshToken(String token) {
        String digest = StaffFactor.digest(token);
        RefreshToken refreshToken = refreshTokenRepository
            .lockByPresentedToken(digest)
            .orElseThrow(() -> new UnauthorizedException(
                "Invalid refresh token"));

        if (Boolean.TRUE.equals(refreshToken.getIsRevoked()) || !digest.equals(refreshToken.getToken())) {
            // Includes concurrent reuse after waiting for a rotation to commit.
            db.update("update refresh_tokens set is_revoked=true where session_key=? and not is_revoked",
                    refreshToken.getSessionKey());
            throw new UnauthorizedException(
                "Refresh token reuse detected. " +
                "Please login again.");
        }

        if (refreshToken.getExpiresAt()
                .isBefore(LocalDateTime.now())) {
            throw new UnauthorizedException(
                "Refresh token expired. Please login again.");
        }

        return refreshToken;
    }

    @Transactional
    public TokenPair rotateRefreshToken(
            RefreshToken oldToken) {
        // Generate new access token
        String newAccessToken = jwtUtil.generateToken(
            oldToken.getUserPhone(),
            oldToken.getSchoolId(),
            oldToken.getUserRole(),
            oldToken.getUserId(),oldToken.getSessionKey()
        );

        // Generate new refresh token
        String newRefreshTokenValue = 
            jwtUtil.generateRefreshToken();

        // Keep the live row stable. A concurrent revoke waiting on its lock must
        // still match the session after rotation commits.
        String nextDigest = StaffFactor.digest(newRefreshTokenValue);
        RefreshToken history = RefreshToken.builder()
                .token(oldToken.getToken()).replacedByToken(nextDigest).isRevoked(true)
                .sessionKey(oldToken.getSessionKey()).sessionStarted(oldToken.getSessionStarted())
                .lastActivity(oldToken.getLastActivity()).staffProfile(oldToken.getStaffProfile())
                .factorVerified(oldToken.isFactorVerified()).device(oldToken.getDevice())
                .userPhone(oldToken.getUserPhone()).userRole(oldToken.getUserRole())
                .schoolId(oldToken.getSchoolId()).userId(oldToken.getUserId())
                .expiresAt(oldToken.getExpiresAt()).build();
        oldToken.setToken(nextDigest);
        refreshTokenRepository.saveAndFlush(oldToken);
        refreshTokenRepository.save(history);

        return new TokenPair(newAccessToken, 
            newRefreshTokenValue);
    }

    @Transactional
    public void revokeAllForUser(String phone) {
        List<RefreshToken> tokens = refreshTokenRepository
            .findByUserPhoneAndIsRevokedFalse(phone);
        tokens.forEach(t -> t.setIsRevoked(true));
        refreshTokenRepository.saveAll(tokens);
    }
}
