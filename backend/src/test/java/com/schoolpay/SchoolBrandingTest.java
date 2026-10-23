package com.schoolpay;

import com.schoolpay.config.SupabaseConfig;
import com.schoolpay.dto.ReceiptData;
import com.schoolpay.dto.SchoolBrandingRequest;
import com.schoolpay.dto.SchoolBrandingResponse;
import com.schoolpay.model.School;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.service.AuditLogService;
import com.schoolpay.service.FileStorageService;
import com.schoolpay.service.ReceiptService;
import com.schoolpay.service.SchoolService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class SchoolBrandingTest {

    private SchoolRepository schoolRepository;
    private FileStorageService fileStorageService;
    private AuditLogService auditLogService;
    private SchoolService schoolService;

    @BeforeEach
    void setUp() {
        schoolRepository = mock(SchoolRepository.class);
        fileStorageService = mock(FileStorageService.class);
        auditLogService = mock(AuditLogService.class);

        schoolService = new SchoolService(schoolRepository);
        ReflectionTestUtils.setField(schoolService, "fileStorageService", fileStorageService);
        ReflectionTestUtils.setField(schoolService, "auditLogService", auditLogService);
    }

    @Test
    void getSchoolBranding_returnsSchoolBrandingDetails() {
        School school = School.builder()
                .id(1L)
                .name("Rift Valley Academy")
                .address("Alaba, SNNPR")
                .phone("0911000001")
                .tagline("Excellence in Education")
                .primaryColor("#1A56DB")
                .logoUrl("https://example.com/logo.png")
                .subscriptionStatus("ACTIVE")
                .subscriptionEndDate(LocalDate.now().plusMonths(1))
                .build();

        when(schoolRepository.findById(1L)).thenReturn(Optional.of(school));

        SchoolBrandingResponse response = schoolService.getSchoolBranding(1L);

        assertNotNull(response);
        assertEquals(1L, response.getSchoolId());
        assertEquals("Rift Valley Academy", response.getName());
        assertEquals("Excellence in Education", response.getTagline());
        assertEquals("#1A56DB", response.getPrimaryColor());
        assertEquals("https://example.com/logo.png", response.getLogoUrl());
    }

    @Test
    void updateSchoolBranding_validInput_updatesSchool() {
        School school = School.builder()
                .id(1L)
                .name("Old Name")
                .primaryColor("#1A56DB")
                .build();

        when(schoolRepository.findById(1L)).thenReturn(Optional.of(school));
        when(schoolRepository.save(any(School.class))).thenAnswer(invocation -> invocation.getArgument(0));

        SchoolBrandingRequest request = SchoolBrandingRequest.builder()
                .name("Updated Academy")
                .tagline("Leading the Future")
                .primaryColor("#E53E3E")
                .address("Hawassa, Sidama")
                .phone("0922000002")
                .build();

        SchoolBrandingResponse response = schoolService.updateSchoolBranding(1L, request, "0911000003");

        assertNotNull(response);
        assertEquals("Updated Academy", response.getName());
        assertEquals("Leading the Future", response.getTagline());
        assertEquals("#E53E3E", response.getPrimaryColor());
        assertEquals("Hawassa, Sidama", response.getAddress());
        assertEquals("0922000002", response.getPhone());
    }

    @Test
    void updateSchoolBranding_invalidHexColor_throwsException() {
        School school = School.builder()
                .id(1L)
                .name("School")
                .build();

        when(schoolRepository.findById(1L)).thenReturn(Optional.of(school));

        SchoolBrandingRequest request = SchoolBrandingRequest.builder()
                .primaryColor("invalid-color")
                .build();

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class, () ->
                schoolService.updateSchoolBranding(1L, request, "0911000003"));

        assertTrue(ex.getMessage().contains("Invalid color format"));
    }

    @Test
    void uploadSchoolLogo_deletesOldLogoAndSavesNew() throws IOException {
        School school = School.builder()
                .id(1L)
                .name("School")
                .logoUrl("https://supabase.co/old-logo.png")
                .build();

        when(schoolRepository.findById(1L)).thenReturn(Optional.of(school));
        when(schoolRepository.save(any(School.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(fileStorageService.uploadLogo(eq(1L), any())).thenReturn("https://supabase.co/new-logo.png");

        MockMultipartFile file = new MockMultipartFile(
                "logo", "crest.png", "image/png", "dummy-image-content".getBytes()
        );

        SchoolBrandingResponse response = schoolService.uploadSchoolLogo(1L, file, "0911000003");

        verify(fileStorageService, times(1)).deleteLogo(1L, "https://supabase.co/old-logo.png");
        assertEquals("https://supabase.co/new-logo.png", response.getLogoUrl());
    }

    @Test
    void deleteSchoolLogo_removesLogoAndClearsEntity() {
        School school = School.builder()
                .id(1L)
                .name("School")
                .logoUrl("https://supabase.co/current-logo.png")
                .build();

        when(schoolRepository.findById(1L)).thenReturn(Optional.of(school));
        when(schoolRepository.save(any(School.class))).thenAnswer(invocation -> invocation.getArgument(0));

        SchoolBrandingResponse response = schoolService.deleteSchoolLogo(1L, "0911000003");

        verify(fileStorageService, times(1)).deleteLogo(1L, "https://supabase.co/current-logo.png");
        assertNull(response.getLogoUrl());
    }

    @Test
    void fileStorageService_validation_rejectsLargeOrInvalidFiles() {
        FileStorageService realStorage = new FileStorageService();
        SupabaseConfig config = new SupabaseConfig();
        ReflectionTestUtils.setField(realStorage, "supabaseConfig", config);

        // Empty file
        MockMultipartFile emptyFile = new MockMultipartFile("logo", "empty.png", "image/png", new byte[0]);
        assertThrows(IllegalArgumentException.class, () -> realStorage.uploadLogo(1L, emptyFile));

        // File > 2MB
        byte[] largeBytes = new byte[2 * 1024 * 1024 + 10];
        MockMultipartFile largeFile = new MockMultipartFile("logo", "big.png", "image/png", largeBytes);
        assertThrows(IllegalArgumentException.class, () -> realStorage.uploadLogo(1L, largeFile));

        // Invalid mime type
        MockMultipartFile textFile = new MockMultipartFile("logo", "doc.txt", "text/plain", "hello".getBytes());
        assertThrows(IllegalArgumentException.class, () -> realStorage.uploadLogo(1L, textFile));
    }

    @Test
    void receiptService_generatePdf_withBrandingAndGracefulLogoFailure() {
        ReceiptService receiptService = new ReceiptService(mock(com.schoolpay.repository.PaymentRepository.class));

        ReceiptData data = ReceiptData.builder()
                .paymentId(10L)
                .receiptNumber("SP-2025-000010")
                .amount(new BigDecimal("2500.00"))
                .feeTypeName("Grade 5 Tuition")
                .feeTypeType("TUITION")
                .paymentMethod("CASH")
                .monthName("October")
                .year(2025)
                .paidAt(LocalDateTime.now())
                .academicYear("2024/2025")
                .schoolName("Rift Valley Academy")
                .schoolAddress("Alaba, Ethiopia")
                .schoolPhone("0911000001")
                .studentName("Abebe Kebede")
                .studentGrade("Grade 5")
                .parentName("Kebede Tessema")
                .parentPhone("0911111111")
                .primaryColor("#E53E3E")
                .tagline("Excellence in Education")
                .logoUrl("http://unreachable-host-99999.invalid/logo.png")
                .build();

        assertDoesNotThrow(() -> {
            byte[] pdfBytes = receiptService.generatePdf(data);
            assertNotNull(pdfBytes);
            assertTrue(pdfBytes.length > 0);
        });
    }
}
