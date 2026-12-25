package com.schoolpay;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.schoolpay.dto.UpdateStudentRequest;
import com.schoolpay.model.AuditLog;
import com.schoolpay.model.Student;
import com.schoolpay.repository.AuditLogRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.service.AuditLogService;
import com.schoolpay.service.StudentService;
import com.schoolpay.util.AuditDiff;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
public class CacheAndAuditDiffTest {

    @Mock
    private AuditLogRepository auditLogRepository;

    @Mock
    private StudentRepository studentRepository;

    private AuditLogService auditLogService;
    private StudentService studentService;
    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        auditLogService = new AuditLogService();
        ReflectionTestUtils.setField(auditLogService, "auditLogRepository", auditLogRepository);
        ReflectionTestUtils.setField(auditLogService, "objectMapper", objectMapper);

        studentService = new StudentService(null, studentRepository, null, null, null);
        ReflectionTestUtils.setField(studentService, "auditLogService", auditLogService);
    }

    @Test
    void testAuditDiffHelperMethods() {
        Map<String, Object> single = AuditDiff.of("isActive", true);
        assertEquals(true, single.get("isActive"));

        Map<String, Object> two = AuditDiff.before("isActive", false, "role", "ADMIN");
        assertEquals(false, two.get("isActive"));
        assertEquals("ADMIN", two.get("role"));

        Map<String, Object> three = AuditDiff.after("k1", "v1", "k2", "v2", "k3", "v3");
        assertEquals("v1", three.get("k1"));
        assertEquals("v2", three.get("k2"));
        assertEquals("v3", three.get("k3"));

        Object[] change = AuditDiff.fieldChange("status", "UNPAID", "PAID");
        assertEquals(2, change.length);
        assertTrue(change[0] instanceof Map);
        assertTrue(change[1] instanceof Map);
        assertEquals("UNPAID", ((Map<?, ?>) change[0]).get("status"));
        assertEquals("PAID", ((Map<?, ?>) change[1]).get("status"));
    }

    @Test
    void testAuditLogService_truncatesExcessiveFields() {
        String longDesc = "a".repeat(600);
        String longError = "e".repeat(600);
        Map<String, Object> largeMap = Map.of("key", "x".repeat(1200));

        auditLogService.log(
                "0911000003", "SCHOOL_ADMIN", 1L, 1L,
                "TEST_ACTION", "TEST", 1L,
                largeMap, largeMap, "127.0.0.1",
                longDesc, false, longError
        );

        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository).save(captor.capture());

        AuditLog saved = captor.getValue();
        assertEquals(500, saved.getDescription().length());
        assertTrue(saved.getDescription().endsWith("..."));
        assertEquals(500, saved.getErrorMessage().length());
        assertTrue(saved.getErrorMessage().endsWith("..."));
        assertTrue(saved.getBeforeState().length() <= 1000);
        assertTrue(saved.getBeforeState().endsWith("...}"));
        assertTrue(saved.getAfterState().length() <= 1000);
        assertTrue(saved.getAfterState().endsWith("...}"));
    }

    @Test
    void testDeactivateStudent_logsSlimDiffOnly() {
        com.schoolpay.model.School school = com.schoolpay.model.School.builder().id(1L).name("Test School").build();
        Student student = Student.builder()
                .id(5L)
                .fullName("Abebe Kebede")
                .grade("Grade 5")
                .parentPhone("0911111111")
                .isActive(true)
                .school(school)
                .build();

        when(studentRepository.findById(5L)).thenReturn(Optional.of(student));
        when(studentRepository.save(any(Student.class))).thenAnswer(i -> i.getArgument(0));

        studentService.deactivateStudent(5L, 1L);

        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository).save(captor.capture());

        AuditLog saved = captor.getValue();
        assertEquals("STUDENT_DEACTIVATED", saved.getAction());
        assertEquals("{\"isActive\":true}", saved.getBeforeState());
        assertEquals("{\"isActive\":false}", saved.getAfterState());
    }

    @Test
    void testReactivateStudent_logsSlimDiffOnly() {
        com.schoolpay.model.School school = com.schoolpay.model.School.builder().id(1L).name("Test School").build();
        Student student = Student.builder()
                .id(5L)
                .fullName("Abebe Kebede")
                .grade("Grade 5")
                .parentPhone("0911111111")
                .isActive(false)
                .school(school)
                .build();

        when(studentRepository.findById(5L)).thenReturn(Optional.of(student));
        when(studentRepository.save(any(Student.class))).thenAnswer(i -> i.getArgument(0));

        studentService.reactivateStudent(5L, 1L);

        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository).save(captor.capture());

        AuditLog saved = captor.getValue();
        assertEquals("STUDENT_REACTIVATED", saved.getAction());
        assertEquals("{\"isActive\":false}", saved.getBeforeState());
        assertEquals("{\"isActive\":true}", saved.getAfterState());
    }

    @Test
    void testUpdateStudent_logsOnlyChangedFieldsInDiff() {
        com.schoolpay.model.School school = com.schoolpay.model.School.builder().id(1L).name("Test School").build();
        Student student = Student.builder()
                .id(5L)
                .fullName("Old Name")
                .grade("Grade 5")
                .parentPhone("0911111111")
                .hasBus(false)
                .isActive(true)
                .school(school)
                .build();

        when(studentRepository.findById(5L)).thenReturn(Optional.of(student));
        when(studentRepository.save(any(Student.class))).thenAnswer(i -> i.getArgument(0));

        UpdateStudentRequest req = UpdateStudentRequest.builder()
                .fullName("New Name")
                .grade("Grade 5") // unchanged
                .parentPhone("0922222222") // changed
                .hasBus(true) // changed
                .build();

        studentService.updateStudent(5L, req, 1L);

        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository).save(captor.capture());

        AuditLog saved = captor.getValue();
        assertEquals("STUDENT_UPDATED", saved.getAction());
        assertFalse(saved.getBeforeState().contains("Grade 5"));
        assertTrue(saved.getBeforeState().contains("Old Name"));
        assertTrue(saved.getAfterState().contains("New Name"));
        assertFalse(saved.getBeforeState().contains("0911111111"));
        assertFalse(saved.getAfterState().contains("0922222222"));
        assertTrue(saved.getBeforeState().contains("[REDACTED]"));
        assertTrue(saved.getAfterState().contains("[CHANGED]"));
    }

    @Test
    void testSuperAdminCacheEndpoints() {
        org.springframework.cache.caffeine.CaffeineCacheManager cacheManager =
                new org.springframework.cache.caffeine.CaffeineCacheManager("fee-types", "dashboard-stats");
        cacheManager.setCaffeine(com.github.benmanes.caffeine.cache.Caffeine.newBuilder().recordStats());

        // Put an item in cache
        cacheManager.getCache("fee-types").put("1::active", "cachedValue");
        assertEquals("cachedValue", cacheManager.getCache("fee-types").get("1::active", String.class));

        com.schoolpay.controller.SuperAdminController superAdminController =
                new com.schoolpay.controller.SuperAdminController(null, null, null, null, null, null);
        ReflectionTestUtils.setField(superAdminController, "cacheManager", cacheManager);

        var statsResp = superAdminController.getCacheStats();
        assertNotNull(statsResp.getBody());
        assertTrue(statsResp.getBody().isSuccess());
        Map<String, Object> stats = statsResp.getBody().getData();
        assertTrue(stats.containsKey("fee-types"));
        assertTrue(stats.containsKey("dashboard-stats"));

        var clearResp = superAdminController.clearAllCaches();
        assertTrue(clearResp.getBody().isSuccess());
        assertNull(cacheManager.getCache("fee-types").get("1::active"));
    }
}
