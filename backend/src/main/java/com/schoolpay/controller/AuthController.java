package com.schoolpay.controller;

import com.schoolpay.dto.AdminLoginRequest;
import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.AuthResponse;
import com.schoolpay.dto.ParentAuthResponse;
import com.schoolpay.dto.ParentLoginRequest;
import com.schoolpay.dto.ParentRegisterRequest;
import com.schoolpay.service.AuthService;
import com.schoolpay.service.ParentAuthService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final ParentAuthService parentAuthService;

    public AuthController(AuthService authService, ParentAuthService parentAuthService) {
        this.authService = authService;
        this.parentAuthService = parentAuthService;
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
}
