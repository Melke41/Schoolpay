package com.schoolpay.util;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Date;

@Component
public class JwtUtil {

    @Value("${jwt.secret}")
    private String secret;

    @Value("${jwt.expiration}")
    private long expiration;

    @Value("${jwt.refresh-expiration:604800000}")
    private Long refreshExpiration;

    public String generateRefreshToken() {
        byte[] randomBytes = new byte[64];
        new SecureRandom().nextBytes(randomBytes);
        return Base64.getUrlEncoder()
                .withoutPadding()
                .encodeToString(randomBytes);
    }

    private SecretKey getSigningKey() {
        return Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    }

    public String generateToken(String phone, Long schoolId, String role, Long adminId) {
        return generateToken(phone,schoolId,role,adminId,null);
    }

    public String generateToken(String phone, Long schoolId, String role, Long adminId, java.util.UUID session) {
        Date now = new Date();
        Date expiryDate = new Date(now.getTime() + expiration);

        Long effectiveSchoolId = "PARENT".equals(role) ? 0L : schoolId;

        var builder = Jwts.builder()
                .claim("phone", phone)
                .claim("schoolId", effectiveSchoolId)
                .claim("role", role)
                .claim("adminId", adminId);

        if ("PARENT".equals(role)) {
            builder.claim("parentId", adminId);
        }

        if (session != null) builder.claim("sid",session.toString());
        return builder
                .issuedAt(now)
                .expiration(expiryDate)
                .signWith(getSigningKey(), Jwts.SIG.HS256)
                .compact();
    }

    public String generateToken(String phone, Long schoolId, String role) {
        return generateToken(phone, schoolId, role, null);
    }

    public Claims getClaims(String token) {
        return Jwts.parser()
                .verifyWith(getSigningKey())
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    public String extractPhone(String token) {
        return getClaims(token).get("phone", String.class);
    }

    public Long extractSchoolId(String token) {
        Object schoolIdObj = getClaims(token).get("schoolId");
        if (schoolIdObj instanceof Number) {
            return ((Number) schoolIdObj).longValue();
        }
        return null;
    }

    public Long extractAdminId(String token) {
        Object adminIdObj = getClaims(token).get("adminId");
        if (adminIdObj instanceof Number) {
            return ((Number) adminIdObj).longValue();
        }
        return null;
    }

    public String extractRole(String token) {
        return getClaims(token).get("role", String.class);
    }

    public boolean validateToken(String token) {
        try {
            Claims claims = getClaims(token);
            return !claims.getExpiration().before(new Date());
        } catch (Exception e) {
            return false;
        }
    }
}
