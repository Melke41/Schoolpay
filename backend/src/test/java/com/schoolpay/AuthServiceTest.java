package com.schoolpay;

import com.schoolpay.dto.AdminLoginRequest;
import com.schoolpay.dto.AuthResponse;
import com.schoolpay.exception.UnauthorizedException;
import com.schoolpay.model.Admin;
import com.schoolpay.model.School;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.service.AuthService;
import com.schoolpay.util.JwtUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

class AuthServiceTest {

    private AdminRepository adminRepository;
    private JwtUtil jwtUtil;
    private BCryptPasswordEncoder passwordEncoder;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        adminRepository = Mockito.mock(AdminRepository.class);
        jwtUtil = Mockito.mock(JwtUtil.class);
        passwordEncoder = new BCryptPasswordEncoder();
        authService = new AuthService(adminRepository, jwtUtil, passwordEncoder);
    }

    @Test
    void loginAdmin_whenCredentialsAreValid_returnsAuthResponse() {
        Admin admin = Admin.builder()
                .id(1L)
                .name("Jane Doe")
                .phone("5551234")
                .passwordHash(passwordEncoder.encode("secret"))
                .role("SUPER_ADMIN")
                .isActive(true)
                .school(School.builder().id(99L).build())
                .build();

        when(adminRepository.findByPhone(eq("5551234"))).thenReturn(Optional.of(admin));
        when(jwtUtil.generateToken(eq("5551234"), eq(99L), eq("SUPER_ADMIN"), eq(1L))).thenReturn("token-value");

        AuthResponse response = authService.loginAdmin(new AdminLoginRequest("5551234", "secret"));

        assertEquals("token-value", response.getToken());
        assertEquals("SUPER_ADMIN", response.getRole());
        assertEquals(99L, response.getSchoolId());
        assertEquals("Jane Doe", response.getName());
        assertEquals("5551234", response.getPhone());
    }

    @Test
    void loginAdmin_whenAdminNotFound_throwsUnauthorizedException() {
        when(adminRepository.findByPhone(eq("bad"))).thenReturn(Optional.empty());

        UnauthorizedException exception = assertThrows(UnauthorizedException.class,
                () -> authService.loginAdmin(new AdminLoginRequest("bad", "secret")));

        assertEquals("Invalid phone or password", exception.getMessage());
    }

    @Test
    void loginAdmin_whenPasswordDoesNotMatch_throwsUnauthorizedException() {
        Admin admin = Admin.builder()
                .id(1L)
                .name("Jane Doe")
                .phone("5551234")
                .passwordHash(passwordEncoder.encode("secret"))
                .role("SUPER_ADMIN")
                .isActive(true)
                .school(School.builder().id(99L).build())
                .build();

        when(adminRepository.findByPhone(eq("5551234"))).thenReturn(Optional.of(admin));

        UnauthorizedException exception = assertThrows(UnauthorizedException.class,
                () -> authService.loginAdmin(new AdminLoginRequest("5551234", "wrong")));

        assertEquals("Invalid phone or password", exception.getMessage());
    }

    @Test
    void loginParent_throwsUnauthorizedException() {
        UnauthorizedException exception = assertThrows(UnauthorizedException.class,
                () -> authService.loginParent(null));

        assertEquals("Parent login coming soon", exception.getMessage());
    }
}
