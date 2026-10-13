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

    public AuthController(AuthService authService,
                          ParentAuthService parentAuthService,
                          RefreshTokenService refreshTokenService,
                          RefreshTokenRepository refreshTokenRepository) {
        this.authService = authService;
        this.parentAuthService = parentAuthService;
        this.refreshTokenService = refreshTokenService;
        this.refreshTokenRepository = refreshTokenRepository;
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponse>> loginAdmin(@Valid @RequestBody AdminLoginRequest request) {
        AuthResponse authResponse = authService.loginAdmin(request);
        return ResponseEntity.ok(ApiResponse.success(authResponse, "Login successful"));
    }

    @PostMapping("/parent-login")
    public ResponseEntity<ApiResponse<ParentAuthResponse>> loginParent(@Valid @RequestBody ParentLoginRequest request) {
        ParentAuthResponse response = parentAuthService.loginParent(request);
        return ResponseEntity.ok(ApiResponse.success(response, "Login successful"));
    }

    @PostMapping("/parent-register")
    public ResponseEntity<ApiResponse<ParentAuthResponse>> registerParent(@Valid @RequestBody ParentRegisterRequest request) {
        ParentAuthResponse response = parentAuthService.registerParent(request);
        return ResponseEntity.ok(ApiResponse.success(response, "Registration successful"));
    }

    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<AuthResponse>> refreshToken(@RequestBody Map<String, String> body) {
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
            });
        }
        return ResponseEntity.ok(ApiResponse.success(null, "Logged out successfully"));
    }
}
