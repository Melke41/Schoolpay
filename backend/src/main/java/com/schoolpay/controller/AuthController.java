package com.schoolpay.controller;

import com.schoolpay.dto.AdminLoginRequest;
import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.AuthResponse;
import com.schoolpay.dto.ParentLoginRequest;
import com.schoolpay.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<AuthResponse>> loginAdmin(@Valid @RequestBody AdminLoginRequest request) {
        AuthResponse authResponse = authService.loginAdmin(request);
        return ResponseEntity.ok(ApiResponse.success(authResponse, "Login successful"));
    }

    @PostMapping("/parent-login")
    public ResponseEntity<ApiResponse<AuthResponse>> loginParent(@Valid @RequestBody ParentLoginRequest request) {
        AuthResponse authResponse = authService.loginParent(request);
        return ResponseEntity.ok(ApiResponse.success(authResponse, "Login successful"));
    }
}
