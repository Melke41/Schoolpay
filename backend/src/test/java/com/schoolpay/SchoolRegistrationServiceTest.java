package com.schoolpay;

import com.schoolpay.dto.ReviewRegistrationRequest;
import com.schoolpay.dto.SchoolRegistrationRequest;
import com.schoolpay.dto.SchoolRegistrationResponse;
import com.schoolpay.model.Admin;
import com.schoolpay.model.School;
import com.schoolpay.model.SchoolRegistration;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.repository.SchoolRegistrationRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.service.*;
import com.schoolpay.util.InputSanitizer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
public class SchoolRegistrationServiceTest {

    @Mock
    private SchoolRegistrationRepository schoolRegistrationRepository;

    @Mock
    private SchoolRepository schoolRepository;

    @Mock
    private AdminRepository adminRepository;

    @Mock
    private NotificationService notificationService;

    @Mock
    private NotificationCenterService notificationCenterService;

    @Mock
    private SubscriptionService subscriptionService;

    @Mock
    private AuditLogService auditLogService;

    @Spy
    private InputSanitizer inputSanitizer = new InputSanitizer();

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private EmailService emailService;

    @InjectMocks
    private SchoolRegistrationService registrationService;

    private SchoolRegistrationRequest validRequest;
    private SchoolRegistration pendingRegistration;

    @BeforeEach
    void setUp() {
        validRequest = SchoolRegistrationRequest.builder()
                .schoolName("Blue Nile Academy")
                .schoolAddress("Hawassa, Ethiopia")
                .schoolPhone("0912000001")
                .schoolType("PRIVATE")
                .estimatedStudentCount(500)
                .city("Hawassa")
                .region("Sidama")
                .contactName("Birtukan Tadesse")
                .contactPhone("0912000002")
                .contactEmail("director@bluenile.et")
                .contactRole("Director")
                .build();

        pendingRegistration = SchoolRegistration.builder()
                .id(1L)
                .schoolName("Blue Nile Academy")
                .schoolAddress("Hawassa, Ethiopia")
                .schoolPhone("0912000001")
                .schoolType("PRIVATE")
                .estimatedStudentCount(500)
                .city("Hawassa")
                .region("Sidama")
                .contactName("Birtukan Tadesse")
                .contactPhone("0912000002")
                .contactEmail("director@bluenile.et")
                .contactRole("Director")
                .status("PENDING")
                .build();
        pendingRegistration.setCreatedAt(LocalDateTime.now());
    }

    @Test
    @DisplayName("Successfully submit school registration")
    void testSubmitRegistration_Success() {
        when(schoolRepository.existsByPhone(anyString())).thenReturn(false);
        when(schoolRegistrationRepository.existsBySchoolPhone(anyString())).thenReturn(false);
        when(schoolRegistrationRepository.existsByContactPhone(anyString())).thenReturn(false);
        when(adminRepository.existsByPhone(anyString())).thenReturn(false);
        when(schoolRegistrationRepository.save(any(SchoolRegistration.class))).thenAnswer(invocation -> {
            SchoolRegistration reg = invocation.getArgument(0);
            reg.setId(10L);
            reg.setCreatedAt(LocalDateTime.now());
            return reg;
        });

        SchoolRegistrationResponse response = registrationService.submitRegistration(validRequest);

        assertNotNull(response);
        assertEquals("Blue Nile Academy", response.getSchoolName());
        assertEquals("0912000001", response.getSchoolPhone());
        assertEquals("PENDING", response.getStatus());

        verify(notificationService).sendSms(eq("0912000002"), contains("REG-10"), eq("registration_received"));
        verify(emailService).sendRegistrationReceivedEmail(eq("director@bluenile.et"), eq("Birtukan Tadesse"), eq("Blue Nile Academy"), eq(10L));
        verify(notificationCenterService).createSuperAdminNotification(
                eq("SCHOOL_REGISTRATION"), anyString(), contains("Blue Nile Academy"), eq(10L), eq("REGISTRATION")
        );
    }

    @Test
    @DisplayName("Submit registration fails when school phone already exists")
    void testSubmitRegistration_DuplicateSchoolPhone() {
        when(schoolRepository.existsByPhone(anyString())).thenReturn(true);

        RuntimeException ex = assertThrows(RuntimeException.class, () ->
                registrationService.submitRegistration(validRequest)
        );

        assertTrue(ex.getMessage().contains("School with this phone already exists"));
    }

    @Test
    @DisplayName("Submit registration fails when contact phone is already an admin")
    void testSubmitRegistration_DuplicateAdminPhone() {
        when(schoolRepository.existsByPhone(anyString())).thenReturn(false);
        when(schoolRegistrationRepository.existsBySchoolPhone(anyString())).thenReturn(false);
        when(schoolRegistrationRepository.existsByContactPhone(anyString())).thenReturn(false);
        when(adminRepository.existsByPhone(anyString())).thenReturn(true);

        RuntimeException ex = assertThrows(RuntimeException.class, () ->
                registrationService.submitRegistration(validRequest)
        );

        assertTrue(ex.getMessage().contains("already a SchoolPay admin"));
    }

    @Test
    @DisplayName("Review registration with APPROVE creates school and admin")
    void testReviewRegistration_Approve() {
        when(schoolRegistrationRepository.findById(1L)).thenReturn(Optional.of(pendingRegistration));
        when(schoolRepository.save(any(School.class))).thenAnswer(invocation -> {
            School s = invocation.getArgument(0);
            s.setId(100L);
            return s;
        });
        when(passwordEncoder.encode(anyString())).thenReturn("hashedTempPassword");
        when(adminRepository.save(any(Admin.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(schoolRegistrationRepository.save(any(SchoolRegistration.class))).thenAnswer(invocation -> invocation.getArgument(0));

        ReviewRegistrationRequest reviewRequest = ReviewRegistrationRequest.builder()
                .action("APPROVE")
                .trialDays(30)
                .subscriptionAmount(BigDecimal.valueOf(1500))
                .build();

        SchoolRegistrationResponse response = registrationService.reviewRegistration(1L, reviewRequest, "0900000000");

        assertNotNull(response);
        assertEquals("APPROVED", response.getStatus());
        assertEquals(100L, response.getCreatedSchoolId());
        assertNotNull(response.getTempPassword());
        assertTrue(response.getTempPassword().startsWith("SP"));

        verify(schoolRepository).save(argThat(s -> "TRIAL".equals(s.getSubscriptionStatus())));
        verify(adminRepository).save(argThat(a -> "0912000002".equals(a.getPhone()) && "SCHOOL_ADMIN".equals(a.getRole())));
        org.mockito.Mockito.verifyNoInteractions(subscriptionService);
        verify(schoolRepository).save(argThat(s -> s.getTrialThrough() != null && BigDecimal.valueOf(1500).equals(s.getFixedMonthlyRate())));
        verify(notificationService).sendSms(eq("0912000002"), contains("approved"), eq("registration_approved"));
        verify(emailService).sendRegistrationApprovedEmail(eq("director@bluenile.et"), eq("Birtukan Tadesse"), eq("Blue Nile Academy"), eq("0912000002"), anyString(), eq("https://schoolpay.et/login"));
        verify(auditLogService).log(eq("0900000000"), eq("SUPER_ADMIN"), isNull(), eq(100L), eq("SCHOOL_REGISTRATION_APPROVED"), anyString(), eq(1L), any(), any(), any(), anyString(), eq(true), any());
    }

    @Test
    @DisplayName("Review registration with REJECT updates status and sends rejection SMS")
    void testReviewRegistration_Reject() {
        when(schoolRegistrationRepository.findById(1L)).thenReturn(Optional.of(pendingRegistration));
        when(schoolRegistrationRepository.save(any(SchoolRegistration.class))).thenAnswer(invocation -> invocation.getArgument(0));

        ReviewRegistrationRequest reviewRequest = ReviewRegistrationRequest.builder()
                .action("REJECT")
                .rejectionReason("School documents could not be verified")
                .build();

        SchoolRegistrationResponse response = registrationService.reviewRegistration(1L, reviewRequest, "0900000000");

        assertNotNull(response);
        assertEquals("REJECTED", response.getStatus());
        assertEquals("School documents could not be verified", response.getRejectionReason());

        verify(notificationService).sendSms(eq("0912000002"), contains("not approved"), eq("registration_rejected"));
        verify(emailService).sendRegistrationRejectedEmail(eq("director@bluenile.et"), eq("Birtukan Tadesse"), eq("Blue Nile Academy"), eq("School documents could not be verified"));
        verify(auditLogService).log(eq("0900000000"), eq("SUPER_ADMIN"), isNull(), isNull(), eq("SCHOOL_REGISTRATION_REJECTED"), anyString(), eq(1L), any(), any(), any(), anyString(), eq(true), any());
    }

    @Test
    @DisplayName("Review registration fails when rejection reason is missing")
    void testReviewRegistration_RejectMissingReason() {
        when(schoolRegistrationRepository.findById(1L)).thenReturn(Optional.of(pendingRegistration));

        ReviewRegistrationRequest reviewRequest = ReviewRegistrationRequest.builder()
                .action("REJECT")
                .rejectionReason("")
                .build();

        assertThrows(IllegalArgumentException.class, () ->
                registrationService.reviewRegistration(1L, reviewRequest, "0900000000")
        );
    }
}
