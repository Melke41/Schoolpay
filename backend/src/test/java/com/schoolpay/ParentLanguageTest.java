package com.schoolpay;

import com.schoolpay.controller.ProfileController;
import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.ParentAuthResponse;
import com.schoolpay.model.Parent;
import com.schoolpay.repository.ParentRepository;
import com.schoolpay.service.AdminService;
import com.schoolpay.service.NotificationPreferenceService;
import com.schoolpay.util.SecurityUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.ResponseEntity;

import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ParentLanguageTest {

    @Mock
    private AdminService adminService;

    @Mock
    private SecurityUtil securityUtil;

    @Mock
    private NotificationPreferenceService preferenceService;

    @Mock
    private ParentRepository parentRepository;

    @InjectMocks
    private ProfileController profileController;

    private Parent testParent;

    @BeforeEach
    void setUp() {
        testParent = Parent.builder()
                .id(100L)
                .name("Abebe Bikila")
                .phone("0911000001")
                .pinHash("hashed")
                .isActive(true)
                .preferredLanguage("en")
                .build();
    }

    @Test
    void testParentDefaultLanguageIsEnglish() {
        Parent newParent = Parent.builder()
                .id(101L)
                .phone("0911000002")
                .pinHash("hashed")
                .build();
        assertEquals("en", newParent.getPreferredLanguage());
    }

    @Test
    void testUpdateLanguageToAmharic() {
        when(securityUtil.getCurrentParentId()).thenReturn(100L);
        when(parentRepository.findById(100L)).thenReturn(Optional.of(testParent));
        when(parentRepository.save(any(Parent.class))).thenAnswer(invocation -> invocation.getArgument(0));

        ResponseEntity<ApiResponse<String>> response = profileController.updateLanguage(Map.of("language", "am"));

        assertNotNull(response.getBody());
        assertEquals("am", response.getBody().getData());
        assertEquals("Language updated", response.getBody().getMessage());
        assertEquals("am", testParent.getPreferredLanguage());
        verify(parentRepository).save(testParent);
    }

    @Test
    void testUpdateLanguageRejectsInvalidLanguage() {
        assertThrows(IllegalArgumentException.class, () -> {
            profileController.updateLanguage(Map.of("language", "fr"));
        });
        verify(parentRepository, never()).save(any());
    }

    @Test
    void testParentAuthResponseIncludesPreferredLanguage() {
        ParentAuthResponse authResponse = ParentAuthResponse.builder()
                .parentId(100L)
                .name("Abebe Bikila")
                .phone("0911000001")
                .role("PARENT")
                .preferredLanguage("am")
                .build();

        assertEquals("am", authResponse.getPreferredLanguage());
    }
}
