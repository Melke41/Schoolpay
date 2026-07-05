package com.schoolpay;

import com.schoolpay.dto.CreateSchoolRequest;
import com.schoolpay.dto.SchoolResponse;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.School;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.service.SchoolService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

class SchoolServiceTest {

    private SchoolRepository schoolRepository;
    private SchoolService schoolService;

    @BeforeEach
    void setUp() {
        schoolRepository = Mockito.mock(SchoolRepository.class);
        schoolService = new SchoolService(schoolRepository);
    }

    @Test
    void createSchool_shouldSaveSchoolAndReturnResponse() {
        CreateSchoolRequest request = CreateSchoolRequest.builder()
                .name("Test School")
                .address("123 Main St")
                .phone("5550000")
                .logoUrl("https://logo.example.com/logo.png")
                .build();

        School saved = School.builder()
                .id(1L)
                .name(request.getName())
                .address(request.getAddress())
                .phone(request.getPhone())
                .logoUrl(request.getLogoUrl())
                .subscriptionStatus("TRIAL")
                .subscriptionEndDate(LocalDate.now().plusDays(30))
                .build();
        saved.setCreatedAt(LocalDateTime.now());

        when(schoolRepository.save(any(School.class))).thenReturn(saved);

        SchoolResponse response = schoolService.createSchool(request);

        assertNotNull(response);
        assertEquals(1L, response.getId());
        assertEquals(request.getName(), response.getName());
        assertEquals(request.getAddress(), response.getAddress());
        assertEquals(request.getPhone(), response.getPhone());
        assertEquals(request.getLogoUrl(), response.getLogoUrl());
        assertEquals("TRIAL", response.getSubscriptionStatus());
        assertNotNull(response.getSubscriptionEndDate());
    }

    @Test
    void getAllSchools_shouldReturnSortedResponses() {
        School newer = School.builder()
                .id(2L)
                .name("Newer School")
                .build();
        newer.setCreatedAt(LocalDateTime.now());
        School older = School.builder()
                .id(1L)
                .name("Older School")
                .build();
        older.setCreatedAt(LocalDateTime.now().minusDays(1));

        when(schoolRepository.findAll()).thenReturn(List.of(older, newer));

        List<SchoolResponse> responses = schoolService.getAllSchools();

        assertEquals(2, responses.size());
        assertEquals(2L, responses.get(0).getId());
        assertEquals(1L, responses.get(1).getId());
    }

    @Test
    void getSchoolById_whenFound_returnsResponse() {
        School school = School.builder()
                .id(1L)
                .name("Sample")
                .build();
        school.setCreatedAt(LocalDateTime.now());

        when(schoolRepository.findById(eq(1L))).thenReturn(Optional.of(school));

        SchoolResponse response = schoolService.getSchoolById(1L);

        assertEquals(1L, response.getId());
        assertEquals("Sample", response.getName());
    }

    @Test
    void getSchoolById_whenNotFound_throwsResourceNotFoundException() {
        when(schoolRepository.findById(eq(2L))).thenReturn(Optional.empty());

        ResourceNotFoundException exception = assertThrows(ResourceNotFoundException.class,
                () -> schoolService.getSchoolById(2L));

        assertEquals("School not found", exception.getMessage());
    }

    @Test
    void updateSchoolSubscription_whenActive_updatesEndDate() {
        School school = School.builder()
                .id(1L)
                .subscriptionStatus("TRIAL")
                .subscriptionEndDate(LocalDate.now().plusDays(30))
                .build();
        school.setCreatedAt(LocalDateTime.now());

        when(schoolRepository.findById(eq(1L))).thenReturn(Optional.of(school));
        when(schoolRepository.save(any(School.class))).thenReturn(school);

        SchoolResponse response = schoolService.updateSchoolSubscription(1L, "ACTIVE");

        assertEquals("ACTIVE", response.getSubscriptionStatus());
        assertNotNull(response.getSubscriptionEndDate());
    }

    @Test
    void updateSchoolSubscription_whenInactive_clearsEndDate() {
        School school = School.builder()
                .id(1L)
                .subscriptionStatus("ACTIVE")
                .subscriptionEndDate(LocalDate.now().plusDays(30))
                .build();
        school.setCreatedAt(LocalDateTime.now());

        when(schoolRepository.findById(eq(1L))).thenReturn(Optional.of(school));
        when(schoolRepository.save(any(School.class))).thenReturn(school);

        SchoolResponse response = schoolService.updateSchoolSubscription(1L, "INACTIVE");

        assertEquals("INACTIVE", response.getSubscriptionStatus());
        assertNull(response.getSubscriptionEndDate());
    }
}
