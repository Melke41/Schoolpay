package com.schoolpay.controller;

import com.schoolpay.dto.AdminLoginRequest;
import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.AuthResponse;
import com.schoolpay.dto.ParentAuthResponse;
import com.schoolpay.dto.ParentLoginRequest;
import com.schoolpay.dto.ParentRegisterRequest;
import com.schoolpay.dto.TokenPair;
import com.schoolpay.exception.UnauthorizedException;
import com.schoolpay.model.RefreshToken;
import com.schoolpay.repository.RefreshTokenRepository;
import com.schoolpay.service.AuthService;
import com.schoolpay.service.ParentAuthService;
import com.schoolpay.service.RateLimitService;
import com.schoolpay.service.RefreshTokenService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final ParentAuthService parentAuthService;
    private final RefreshTokenService refreshTokenService;
    private final RefreshTokenRepository refreshTokenRepository;
    private final RateLimitService rateLimitService;
    private final com.schoolpay.service.AuditLogService auditLogService;

    public AuthController(AuthService authService,
                          ParentAuthService parentAuthService,
                          RefreshTokenService refreshTokenService,
                          RefreshTokenRepository refreshTokenRepository,
                          RateLimitService rateLimitService,
                          @org.springframework.beans.factory.annotation.Autowired(required = false)
                          com.schoolpay.service.AuditLogService auditLogService) {
        this.authService = authService;
        this.parentAuthService = parentAuthService;
        this.refreshTokenService = refreshTokenService;
        this.refreshTokenRepository = refreshTokenRepository;
        this.rateLimitService = rateLimitService;
        this.auditLogService = auditLogService;
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponse>> loginAdmin(
            @Valid @RequestBody AdminLoginRequest request,
            HttpServletRequest httpRequest) {
        String ipAddress = getClientIp(httpRequest);
        AuthResponse authResponse = authService.loginAdmin(request, ipAddress);
        return ResponseEntity.ok(ApiResponse.success(authResponse, "Login successful"));
    }

    @PostMapping("/parent-login")
    public ResponseEntity<ApiResponse<ParentAuthResponse>> loginParent(
            @Valid @RequestBody ParentLoginRequest request,
            HttpServletRequest httpRequest) {
        String ipAddress = getClientIp(httpRequest);
        ParentAuthResponse response = parentAuthService.loginParent(request, ipAddress);
        return ResponseEntity.ok(ApiResponse.success(response, "Login successful"));
    }

    @PostMapping("/parent-register")
    public ResponseEntity<ApiResponse<ParentAuthResponse>> registerParent(
            @Valid @RequestBody ParentRegisterRequest request,
            HttpServletRequest httpRequest) {
        String ipAddress = getClientIp(httpRequest);
        ParentAuthResponse response = parentAuthService.registerParent(request, ipAddress);
        return ResponseEntity.ok(ApiResponse.success(response, "Registration successful"));
    }

    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<AuthResponse>> refreshToken(
            @RequestBody Map<String, String> body,
            HttpServletRequest httpRequest) {
        String ipAddress = getClientIp(httpRequest);
        if (rateLimitService != null) {
            rateLimitService.checkRefreshRateLimit(ipAddress);
        }

        String refreshTokenValue = body != null ? body.get("refreshToken") : null;
        if (refreshTokenValue == null || refreshTokenValue.isBlank()) {
            throw new UnauthorizedException("Refresh token is required");
        }

        // Validate and rotate
        RefreshToken refreshToken = refreshTokenService.validateRefreshToken(refreshTokenValue);
        TokenPair newPair = refreshTokenService.rotateRefreshToken(refreshToken);

        AuthResponse response = new AuthResponse();
        response.setToken(newPair.getAccessToken());
        response.setRefreshToken(newPair.getRefreshToken());
        response.setRole(refreshToken.getUserRole());
        response.setSchoolId(refreshToken.getSchoolId());
        response.setPhone(refreshToken.getUserPhone());

        return ResponseEntity.ok(ApiResponse.success(response, "Token refreshed successfully"));
    }

    @PostMapping("/logout")
    public ResponseEntity<ApiResponse<Void>> logout(
            @RequestBody(required = false) Map<String, String> body,
            HttpServletRequest request) {
        String refreshTokenValue = body != null ? body.get("refreshToken") : null;
        if (refreshTokenValue != null && !refreshTokenValue.isBlank()) {
            refreshTokenService.validateRefreshToken(refreshTokenValue);
            refreshTokenRepository.findByToken(refreshTokenValue).ifPresent(t -> {
                t.setIsRevoked(true);
                refreshTokenRepository.save(t);
                if (auditLogService != null) {
                    auditLogService.logAuthEvent(
                        t.getUserPhone(), t.getUserRole(),
                        t.getUserId(), "LOGOUT",
                        getClientIp(request), true, null);
                }
            });
        }
        return ResponseEntity.ok(ApiResponse.success(null, "Logged out successfully"));
    }

    private String getClientIp(HttpServletRequest request) {
        String xForwardedFor = request.getHeader("X-Forwarded-For");
        if (xForwardedFor != null && !xForwardedFor.isEmpty()) {
            return xForwardedFor.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
