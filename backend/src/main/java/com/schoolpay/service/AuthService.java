package com.schoolpay.service;

import com.schoolpay.dto.AdminLoginRequest;
import com.schoolpay.dto.AuthResponse;
import com.schoolpay.dto.ParentLoginRequest;
import com.schoolpay.exception.UnauthorizedException;
import com.schoolpay.model.Admin;
import com.schoolpay.model.RefreshToken;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.util.JwtUtil;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class AuthService {

    private final AdminRepository adminRepository;
    private final JwtUtil jwtUtil;
    private final BCryptPasswordEncoder passwordEncoder;
    private final RefreshTokenService refreshTokenService;
    private final RateLimitService rateLimitService;

    public AuthService(AdminRepository adminRepository,
                       JwtUtil jwtUtil,
                       BCryptPasswordEncoder passwordEncoder,
                       RefreshTokenService refreshTokenService,
                       RateLimitService rateLimitService) {
        this.adminRepository = adminRepository;
        this.jwtUtil = jwtUtil;
        this.passwordEncoder = passwordEncoder;
        this.refreshTokenService = refreshTokenService;
        this.rateLimitService = rateLimitService;
    }

    public AuthResponse loginAdmin(AdminLoginRequest request, String ipAddress) {
        // Check account lockout first
        if (rateLimitService != null) {
            rateLimitService.checkAccountLocked(request.getPhone());
            // Check rate limit bucket
            rateLimitService.checkLoginRateLimit(request.getPhone());
        }

        try {
            Admin admin = adminRepository.findByPhone(request.getPhone())
                    .orElseThrow(() -> {
                        if (rateLimitService != null) {
                            rateLimitService.recordLoginAttempt(request.getPhone(), "ADMIN", false, ipAddress);
                        }
                        return new UnauthorizedException("Invalid phone or password");
                    });

            if (!admin.getIsActive()) {
                if (rateLimitService != null) {
                    rateLimitService.recordLoginAttempt(request.getPhone(), "ADMIN", false, ipAddress);
                }
                throw new UnauthorizedException("Invalid phone or password");
            }

            if (!passwordEncoder.matches(request.getPassword(), admin.getPasswordHash())) {
                // Record failed attempt
                if (rateLimitService != null) {
                    rateLimitService.recordLoginAttempt(request.getPhone(), "ADMIN", false, ipAddress);
                }
                throw new UnauthorizedException("Invalid phone or password");
            }

            // Record successful attempt
            if (rateLimitService != null) {
                rateLimitService.recordLoginAttempt(request.getPhone(), "ADMIN", true, ipAddress);
            }

            Long schoolId = admin.getSchool() != null ? admin.getSchool().getId() : 0L;
            String token = jwtUtil.generateToken(admin.getPhone(), schoolId, admin.getRole(), admin.getId());

            RefreshToken refreshToken = refreshTokenService.createRefreshToken(
                    admin.getPhone(),
                    admin.getRole(),
                    schoolId,
                    admin.getId()
            );

            return new AuthResponse(token, refreshToken.getToken(), admin.getRole(), schoolId, admin.getName(), admin.getPhone());
        } catch (UnauthorizedException e) {
            throw e;
        }
    }

    public AuthResponse loginAdmin(AdminLoginRequest request) {
        return loginAdmin(request, null);
    }

    public AuthResponse loginParent(ParentLoginRequest request) {
        throw new UnauthorizedException("Parent login coming soon");
    }
}
