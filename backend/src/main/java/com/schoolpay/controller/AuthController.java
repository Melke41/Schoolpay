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
import com.schoolpay.util.CookieUtil;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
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
    private final CookieUtil cookieUtil;

    public AuthController(AuthService authService,
                          ParentAuthService parentAuthService,
                          RefreshTokenService refreshTokenService,
                          RefreshTokenRepository refreshTokenRepository,
                          RateLimitService rateLimitService,
                          @Autowired(required = false)
                          com.schoolpay.service.AuditLogService auditLogService,
                          @Autowired(required = false)
                          CookieUtil cookieUtil) {
        this.authService = authService;
        this.parentAuthService = parentAuthService;
        this.refreshTokenService = refreshTokenService;
        this.refreshTokenRepository = refreshTokenRepository;
        this.rateLimitService = rateLimitService;
        this.auditLogService = auditLogService;
        this.cookieUtil = cookieUtil;
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponse>> loginAdmin(
            @Valid @RequestBody AdminLoginRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {
        String ipAddress = getClientIp(httpRequest);
        AuthResponse authResponse = authService.loginAdmin(request, ipAddress);

        // Set refresh token as HttpOnly cookie
        if (cookieUtil != null && authResponse.getRefreshToken() != null) {
            ResponseCookie cookie = cookieUtil.createRefreshCookie(authResponse.getRefreshToken());
            httpResponse.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
        }

        // Remove refresh token from response body (now stored in cookie)
        authResponse.setRefreshToken(null);

        return ResponseEntity.ok(ApiResponse.success(authResponse, "Login successful"));
    }

    @PostMapping("/parent-login")
    public ResponseEntity<ApiResponse<ParentAuthResponse>> loginParent(
            @Valid @RequestBody ParentLoginRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {
        String ipAddress = getClientIp(httpRequest);
        ParentAuthResponse response = parentAuthService.loginParent(request, ipAddress);

        if (cookieUtil != null && response.getRefreshToken() != null) {
            ResponseCookie cookie = cookieUtil.createRefreshCookie(response.getRefreshToken());
            httpResponse.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
        }

        response.setRefreshToken(null);

        return ResponseEntity.ok(ApiResponse.success(response, "Login successful"));
    }

    @PostMapping("/parent-register")
    public ResponseEntity<ApiResponse<ParentAuthResponse>> registerParent(
            @Valid @RequestBody ParentRegisterRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {
        String ipAddress = getClientIp(httpRequest);
        ParentAuthResponse response = parentAuthService.registerParent(request, ipAddress);

        if (cookieUtil != null && response.getRefreshToken() != null) {
            ResponseCookie cookie = cookieUtil.createRefreshCookie(response.getRefreshToken());
            httpResponse.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
        }

        response.setRefreshToken(null);

        return ResponseEntity.ok(ApiResponse.success(response, "Registration successful"));
    }

    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<AuthResponse>> refreshToken(
            @RequestBody(required = false) Map<String, String> body,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {
        String ipAddress = getClientIp(httpRequest);
        if (rateLimitService != null) {
            rateLimitService.checkRefreshRateLimit(ipAddress);
        }

        // Read refresh token from cookie first
        String refreshTokenValue = cookieUtil != null ? cookieUtil.extractFromRequest(httpRequest) : null;

        // Fallback: check request body for backward compatibility
        if (refreshTokenValue == null && body != null) {
            refreshTokenValue = body.get("refreshToken");
        }

        if (refreshTokenValue == null || refreshTokenValue.isBlank()) {
            throw new UnauthorizedException("Refresh token is required");
        }

        // Validate and rotate
        RefreshToken refreshToken = refreshTokenService.validateRefreshToken(refreshTokenValue);
        TokenPair newPair = refreshTokenService.rotateRefreshToken(refreshToken);

        // Set new refresh token as cookie
        if (cookieUtil != null) {
            ResponseCookie newCookie = cookieUtil.createRefreshCookie(newPair.getRefreshToken());
            httpResponse.addHeader(HttpHeaders.SET_COOKIE, newCookie.toString());
        }

        AuthResponse response = new AuthResponse();
        response.setToken(newPair.getAccessToken());
        response.setRefreshToken(null); // in cookie now
        response.setRole(refreshToken.getUserRole());
        response.setSchoolId(refreshToken.getSchoolId());
        response.setPhone(refreshToken.getUserPhone());

        return ResponseEntity.ok(ApiResponse.success(response, "Token refreshed successfully"));
    }

    @PostMapping("/logout")
    public ResponseEntity<ApiResponse<Void>> logout(
            @RequestBody(required = false) Map<String, String> body,
            HttpServletRequest request,
            HttpServletResponse httpResponse) {
        // Read from cookie first
        String refreshTokenValue = cookieUtil != null ? cookieUtil.extractFromRequest(request) : null;

        // Fallback to body
        if (refreshTokenValue == null && body != null) {
            refreshTokenValue = body.get("refreshToken");
        }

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

        // Clear the cookie
        if (cookieUtil != null) {
            ResponseCookie clearCookie = cookieUtil.createClearCookie();
            httpResponse.addHeader(HttpHeaders.SET_COOKIE, clearCookie.toString());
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
