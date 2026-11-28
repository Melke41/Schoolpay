package com.schoolpay;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.schoolpay.dto.AuditLogResponse;
import com.schoolpay.model.AuditLog;
import com.schoolpay.repository.AuditLogRepository;
import com.schoolpay.service.AuditLogService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
public class AuditLogServiceTest {

    @Mock
    private AuditLogRepository auditLogRepository;

    @InjectMocks
    private AuditLogService auditLogService;

    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        ReflectionTestUtils.setField(auditLogService, "objectMapper", objectMapper);
    }

    @Test
    void log_successfulPersist() {
        auditLogService.log(
                "0911000003",
                "SCHOOL_ADMIN",
                1L,
                2L,
                "STUDENT_CREATED",
                "STUDENT",
                10L,
                null,
                "{\"name\":\"John\"}",
                "127.0.0.1",
                "Student created",
                true,
                null
        );

        verify(auditLogRepository, times(1)).save(any(AuditLog.class));
    }

    @Test
    void log_exceptionNeverThrows() {
        when(auditLogRepository.save(any(AuditLog.class))).thenThrow(new RuntimeException("DB error"));

        assertDoesNotThrow(() -> {
            auditLogService.log(
                    "0911000003",
                    "SCHOOL_ADMIN",
                    1L,
                    2L,
                    "PAYMENT_RECORDED",
                    "PAYMENT",
                    5L,
                    null,
                    null,
                    "127.0.0.1",
                    "Payment",
                    true,
                    null
            );
        });
    }

    @Test
    void testAuditLogNeverThrows() {
        assertDoesNotThrow(() ->
            auditLogService.logAuthEvent(
                null, null, null,
                "TEST", null, false, "test error"));
    }

    @Test
    void getSchoolAuditLogs_returnsMappedResponses() {
        AuditLog log = new AuditLog();
        ReflectionTestUtils.setField(log, "id", 100L);
        log.setSchoolId(1L);
        log.setActorPhone("0911000003");
        log.setActorRole("SCHOOL_ADMIN");
        log.setAction("PAYMENT_RECORDED");
        log.setResourceType("PAYMENT");
        log.setResourceId(5L);
        log.setDescription("Cash payment");
        log.setIpAddress("127.0.0.1");
        log.setSuccess(true);
        log.setLoggedAt(LocalDateTime.now().minusMinutes(5));

        when(auditLogRepository.findTop50BySchoolIdOrderByLoggedAtDesc(1L))
                .thenReturn(List.of(log));

        List<AuditLogResponse> result = auditLogService.getSchoolAuditLogs(1L);

        assertEquals(1, result.size());
        assertEquals("PAYMENT_RECORDED", result.get(0).getAction());
        assertEquals("5m ago", result.get(0).getTimeAgo());
    }

    @Test
    void getAllAuditLogs_returnsMappedResponses() {
        AuditLog log = new AuditLog();
        ReflectionTestUtils.setField(log, "id", 101L);
        log.setActorPhone("0900000000");
        log.setActorRole("SUPER_ADMIN");
        log.setAction("SCHOOL_CREATED");
        log.setResourceType("SCHOOL");
        log.setResourceId(1L);
        log.setSuccess(true);
        log.setLoggedAt(LocalDateTime.now());

        when(auditLogRepository.findTop100ByOrderByLoggedAtDesc())
                .thenReturn(List.of(log));

        List<AuditLogResponse> result = auditLogService.getAllAuditLogs();

        assertEquals(1, result.size());
        assertEquals("SCHOOL_CREATED", result.get(0).getAction());
        assertEquals("Just now", result.get(0).getTimeAgo());
    }

    @Test
    void getResourceHistory_withSchoolId_usesSchoolScopedRepositoryQuery() {
        AuditLog log = new AuditLog();
        ReflectionTestUtils.setField(log, "id", 102L);
        log.setSchoolId(1L);
        log.setAction("PAYMENT_RECORDED");
        log.setResourceType("PAYMENT");
        log.setResourceId(55L);
        log.setSuccess(true);
        log.setLoggedAt(LocalDateTime.now());

        when(auditLogRepository.findByResourceTypeAndResourceIdAndSchoolId("PAYMENT", 55L, 1L))
                .thenReturn(List.of(log));

        List<AuditLogResponse> school1Logs = auditLogService.getResourceHistory("PAYMENT", 55L, 1L);
        List<AuditLogResponse> school2Logs = auditLogService.getResourceHistory("PAYMENT", 55L, 2L);

        assertEquals(1, school1Logs.size());
        assertEquals(1L, school1Logs.get(0).getSchoolId());
        assertTrue(school2Logs.isEmpty());
        verify(auditLogRepository, never()).findByResourceTypeAndResourceId(anyString(), anyLong());
    }
}
