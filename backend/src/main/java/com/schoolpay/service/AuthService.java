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

    public AuthService(AdminRepository adminRepository, JwtUtil jwtUtil, BCryptPasswordEncoder passwordEncoder, RefreshTokenService refreshTokenService) {
        this.adminRepository = adminRepository;
        this.jwtUtil = jwtUtil;
        this.passwordEncoder = passwordEncoder;
        this.refreshTokenService = refreshTokenService;
    }

    public AuthResponse loginAdmin(AdminLoginRequest request) {
        Admin admin = adminRepository.findByPhone(request.getPhone())
                .orElseThrow(() -> new UnauthorizedException("Invalid phone or password"));

        if (!admin.getIsActive()) {
            throw new UnauthorizedException("Invalid phone or password");
        }

        if (!passwordEncoder.matches(request.getPassword(), admin.getPasswordHash())) {
            throw new UnauthorizedException("Invalid phone or password");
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
    }

    public AuthResponse loginParent(ParentLoginRequest request) {
        throw new UnauthorizedException("Parent login coming soon");
    }
}
