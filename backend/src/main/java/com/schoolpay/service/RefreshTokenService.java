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

    @Autowired(required = false)
    private com.schoolpay.util.LogMasker logMasker = new com.schoolpay.util.LogMasker();

    @Transactional
    public RefreshToken createRefreshToken(
            String phone, String role, 
            Long schoolId, Long userId) {
        
        // Revoke all existing tokens for this user
        // (one active session per user)
        List<RefreshToken> existing = refreshTokenRepository
            .findByUserPhoneAndIsRevokedFalse(phone);
        existing.forEach(t -> t.setIsRevoked(true));
        refreshTokenRepository.saveAll(existing);

        RefreshToken token = new RefreshToken();
        token.setToken(jwtUtil.generateRefreshToken());
        token.setUserPhone(phone);
        token.setUserRole(role);
        token.setSchoolId(schoolId);
        token.setUserId(userId);
        token.setExpiresAt(LocalDateTime.now()
            .plusSeconds(refreshExpiration / 1000));
        token.setIsRevoked(false);

        log.info("Refresh token created for: {}", 
            logMasker.maskPhone(phone));

        return refreshTokenRepository.save(token);
    }

    @Transactional
    public RefreshToken validateRefreshToken(String token) {
        RefreshToken refreshToken = refreshTokenRepository
            .findByToken(token)
            .orElseThrow(() -> new UnauthorizedException(
                "Invalid refresh token"));

        if (Boolean.TRUE.equals(refreshToken.getIsRevoked())) {
            // Token reuse detected — security event
            // Revoke ALL tokens for this user
            revokeAllForUser(refreshToken.getUserPhone());
            log.warn("Refresh token reuse detected for user phone: {}, role: {}", 
                logMasker.maskPhone(refreshToken.getUserPhone()), refreshToken.getUserRole());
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
            oldToken.getUserId()
        );

        // Generate new refresh token
        String newRefreshTokenValue = 
            jwtUtil.generateRefreshToken();

        // Revoke old token and link to new
        oldToken.setIsRevoked(true);
        oldToken.setReplacedByToken(newRefreshTokenValue);
        refreshTokenRepository.save(oldToken);

        // Create new refresh token
        RefreshToken newRefreshToken = new RefreshToken();
        newRefreshToken.setToken(newRefreshTokenValue);
        newRefreshToken.setUserPhone(oldToken.getUserPhone());
        newRefreshToken.setUserRole(oldToken.getUserRole());
        newRefreshToken.setSchoolId(oldToken.getSchoolId());
        newRefreshToken.setUserId(oldToken.getUserId());
        newRefreshToken.setExpiresAt(
            LocalDateTime.now().plusSeconds(
                refreshExpiration / 1000));
        newRefreshToken.setIsRevoked(false);
        refreshTokenRepository.save(newRefreshToken);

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
