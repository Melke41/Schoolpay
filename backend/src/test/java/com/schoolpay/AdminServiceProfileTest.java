package com.schoolpay;

import com.schoolpay.dto.AdminProfileResponse;
import com.schoolpay.dto.ChangePasswordRequest;
import com.schoolpay.dto.UpdateProfileRequest;
import com.schoolpay.model.Admin;
import com.schoolpay.model.School;
import com.schoolpay.exception.UnauthorizedException;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.service.AdminService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AdminServiceProfileTest {

    @Mock
    private AdminRepository adminRepository;

    @Mock
    private com.schoolpay.repository.SchoolRepository schoolRepository;

    @Mock
    private org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder passwordEncoder;

    @InjectMocks
    private AdminService adminService;

    private Admin schoolAdmin;
    private School school;

    @BeforeEach
    void setUp() {
        school = School.builder()
                .id(1L)
                .name("Rift Valley Academy")
                .address("Alaba, Ethiopia")
                .phone("0911000001")
                .subscriptionStatus("TRIAL")
                .build();

        schoolAdmin = Admin.builder()
                .id(2L)
                .name("School Admin")
                .phone("0911000002")
                .role("SCHOOL_ADMIN")
                .isActive(true)
                .passwordHash("encodedCurrentPassword")
                .school(school)
                .build();
        schoolAdmin.setCreatedAt(LocalDateTime.now());
    }

    @Test
    void testGetAdminProfile_WithSchool() {
        when(adminRepository.findById(2L)).thenReturn(Optional.of(schoolAdmin));

        AdminProfileResponse response = adminService.getAdminProfile(2L);

        assertNotNull(response);
        assertEquals(2L, response.getId());
        assertEquals("School Admin", response.getName());
        assertEquals("0911000002", response.getPhone());
        assertEquals("SCHOOL_ADMIN", response.getRole());
        assertEquals(1L, response.getSchoolId());
        assertEquals("Rift Valley Academy", response.getSchoolName());
        assertEquals("Alaba, Ethiopia", response.getSchoolAddress());
        assertEquals("0911000001", response.getSchoolPhone());
        assertEquals("TRIAL", response.getSubscriptionStatus());
    }

    @Test
    void testGetAdminProfile_SuperAdminWithoutSchool() {
        Admin superAdmin = Admin.builder()
                .id(1L)
                .name("Super Admin")
                .phone("0900000000")
                .role("SUPER_ADMIN")
                .isActive(true)
                .passwordHash("encodedPass")
                .school(null)
                .build();
        superAdmin.setCreatedAt(LocalDateTime.now());

        when(adminRepository.findById(1L)).thenReturn(Optional.of(superAdmin));

        AdminProfileResponse response = adminService.getAdminProfile(1L);

        assertNotNull(response);
        assertEquals(1L, response.getId());
        assertNull(response.getSchoolId());
        assertNull(response.getSchoolName());
    }

    @Test
    void testUpdateAdminName_Success() {
        when(adminRepository.findById(2L)).thenReturn(Optional.of(schoolAdmin));
        when(adminRepository.save(any(Admin.class))).thenAnswer(invocation -> invocation.getArgument(0));

        UpdateProfileRequest request = new UpdateProfileRequest();
        request.setName("Updated Admin Name");

        AdminProfileResponse response = adminService.updateAdminName(2L, request);

        assertEquals("Updated Admin Name", response.getName());
        verify(adminRepository).save(schoolAdmin);
    }

    @Test
    void testChangePassword_Success() {
        when(adminRepository.findById(2L)).thenReturn(Optional.of(schoolAdmin));
        when(passwordEncoder.matches("CurrentPass@123", "encodedCurrentPassword")).thenReturn(true);
        when(passwordEncoder.matches("NewPass@456789", "encodedCurrentPassword")).thenReturn(false);
        when(passwordEncoder.encode("NewPass@456789")).thenReturn("encodedNewPassword");

        ChangePasswordRequest request = new ChangePasswordRequest();
        request.setCurrentPassword("CurrentPass@123");
        request.setNewPassword("NewPass@456789");
        request.setConfirmPassword("NewPass@456789");

        adminService.changePassword(2L, request);

        assertEquals("encodedNewPassword", schoolAdmin.getPasswordHash());
        verify(adminRepository).save(schoolAdmin);
    }

    @Test
    void testChangePassword_IncorrectCurrentPassword() {
        when(adminRepository.findById(2L)).thenReturn(Optional.of(schoolAdmin));
        when(passwordEncoder.matches("WrongPass@123", "encodedCurrentPassword")).thenReturn(false);

        ChangePasswordRequest request = new ChangePasswordRequest();
        request.setCurrentPassword("WrongPass@123");
        request.setNewPassword("NewPass@456789");
        request.setConfirmPassword("NewPass@456789");

        UnauthorizedException ex = assertThrows(UnauthorizedException.class, () ->
                adminService.changePassword(2L, request)
        );
        assertEquals("Current password is incorrect", ex.getMessage());
        verify(adminRepository, never()).save(any());
    }

    @Test
    void testChangePassword_MismatchedConfirmPassword() {
        when(adminRepository.findById(2L)).thenReturn(Optional.of(schoolAdmin));
        when(passwordEncoder.matches("CurrentPass@123", "encodedCurrentPassword")).thenReturn(true);

        ChangePasswordRequest request = new ChangePasswordRequest();
        request.setCurrentPassword("CurrentPass@123");
        request.setNewPassword("NewPass@456789");
        request.setConfirmPassword("DifferentPass@789");

        RuntimeException ex = assertThrows(RuntimeException.class, () ->
                adminService.changePassword(2L, request)
        );
        assertEquals("New password and confirm password do not match", ex.getMessage());
        verify(adminRepository, never()).save(any());
    }

    @Test
    void testChangePassword_SameAsCurrentPassword() {
        when(adminRepository.findById(2L)).thenReturn(Optional.of(schoolAdmin));
        when(passwordEncoder.matches("CurrentPass@123", "encodedCurrentPassword")).thenReturn(true);
        when(passwordEncoder.matches("CurrentPass@123", "encodedCurrentPassword")).thenReturn(true);

        ChangePasswordRequest request = new ChangePasswordRequest();
        request.setCurrentPassword("CurrentPass@123");
        request.setNewPassword("CurrentPass@123");
        request.setConfirmPassword("CurrentPass@123");

        RuntimeException ex = assertThrows(RuntimeException.class, () ->
                adminService.changePassword(2L, request)
        );
        assertEquals("New password must be different from current password", ex.getMessage());
        verify(adminRepository, never()).save(any());
    }
}
