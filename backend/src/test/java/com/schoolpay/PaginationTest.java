package com.schoolpay;

import com.schoolpay.dto.AuditLogResponse;
import com.schoolpay.dto.PagedResponse;
import com.schoolpay.dto.PaymentResponse;
import com.schoolpay.dto.StudentResponse;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.service.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.data.domain.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;

class PaginationTest {

    private StudentRepository studentRepository;
    private SchoolRepository schoolRepository;
    private FeeTypeRepository feeTypeRepository;
    private PaymentRepository paymentRepository;
    private AuditLogRepository auditLogRepository;
    private ParentRepository parentRepository;

    private StudentService studentService;
    private PaymentService paymentService;
    private AuditLogService auditLogService;
    private ParentService parentService;

    @BeforeEach
    void setUp() {
        studentRepository = Mockito.mock(StudentRepository.class);
        schoolRepository = Mockito.mock(SchoolRepository.class);
        feeTypeRepository = Mockito.mock(FeeTypeRepository.class);
        paymentRepository = Mockito.mock(PaymentRepository.class);
        auditLogRepository = Mockito.mock(AuditLogRepository.class);
        parentRepository = Mockito.mock(ParentRepository.class);

        studentService = new StudentService(schoolRepository, studentRepository, feeTypeRepository, paymentRepository);
        paymentService = new PaymentService(paymentRepository, studentRepository, feeTypeRepository, null, null);
        
        auditLogService = new AuditLogService();
        org.springframework.test.util.ReflectionTestUtils.setField(auditLogService, "auditLogRepository", auditLogRepository);

        parentService = new ParentService(parentRepository, studentRepository, feeTypeRepository, paymentRepository, studentService, null);
    }

    @Test
    void pagedResponse_fromPage_mapsCorrectly() {
        List<String> items = List.of("A", "B");
        Page<String> springPage = new PageImpl<>(items, PageRequest.of(0, 2), 5);

        PagedResponse<String> response = PagedResponse.from(springPage);

        assertEquals(2, response.getContent().size());
        assertEquals(0, response.getPage());
        assertEquals(2, response.getSize());
        assertEquals(5L, response.getTotalElements());
        assertEquals(3, response.getTotalPages());
        assertTrue(response.getFirst());
        assertFalse(response.getLast());
        assertFalse(response.getEmpty());
    }

    @Test
    void getActiveStudents_withoutSearch_callsFindBySchoolIdAndIsActiveTrue() {
        School school = new School();
        school.setId(1L);
        school.setName("Test School");

        Student s1 = Student.builder().id(1L).fullName("Abebe").grade("1").school(school).isActive(true).build();
        Student s2 = Student.builder().id(2L).fullName("Kebede").grade("2").school(school).isActive(true).build();

        Page<Student> page = new PageImpl<>(List.of(s1, s2), PageRequest.of(0, 2), 2);
        when(studentRepository.findBySchoolIdAndIsActiveTrue(eq(1L), any(Pageable.class))).thenReturn(page);

        PagedResponse<StudentResponse> result = studentService.getActiveStudents(1L, 0, 2, null);

        assertNotNull(result);
        assertEquals(2, result.getContent().size());
        assertEquals("Abebe", result.getContent().get(0).getFullName());
        assertEquals(0, result.getPage());
        assertEquals(2, result.getSize());
        assertEquals(2L, result.getTotalElements());
    }

    @Test
    void getActiveStudents_withSearch_callsSearchActiveStudents() {
        School school = new School();
        school.setId(1L);

        Student s1 = Student.builder().id(1L).fullName("Abebe").grade("1").school(school).isActive(true).build();

        Page<Student> page = new PageImpl<>(List.of(s1), PageRequest.of(0, 10), 1);
        when(studentRepository.searchActiveStudents(eq(1L), eq("Abebe"), any(Pageable.class))).thenReturn(page);

        PagedResponse<StudentResponse> result = studentService.getActiveStudents(1L, 0, 10, "Abebe");

        assertNotNull(result);
        assertEquals(1, result.getContent().size());
        assertEquals("Abebe", result.getContent().get(0).getFullName());
    }

    @Test
    void getPaymentsBySchool_paginated() {
        School school = new School();
        school.setId(1L);

        Payment p1 = Payment.builder().id(10L).school(school).amount(new BigDecimal("1000")).status("PAID").build();
        Page<Payment> page = new PageImpl<>(List.of(p1), PageRequest.of(0, 5), 1);

        when(paymentRepository.findBySchoolIdOrderByPaidAtDesc(eq(1L), any(Pageable.class))).thenReturn(page);

        PagedResponse<PaymentResponse> result = paymentService.getPaymentsBySchool(1L, null, null, 0, 5);

        assertNotNull(result);
        assertEquals(1, result.getContent().size());
        assertEquals(10L, result.getContent().get(0).getId());
    }

    @Test
    void getPaymentsBySchool_withMonthAndYear_paginated() {
        School school = new School();
        school.setId(1L);

        Payment p1 = Payment.builder().id(10L).school(school).amount(new BigDecimal("1000")).month(5).year(2025).status("PAID").build();
        Page<Payment> page = new PageImpl<>(List.of(p1), PageRequest.of(0, 5), 1);

        when(paymentRepository.findBySchoolIdAndMonthAndYearOrderByPaidAtDesc(eq(1L), eq(5), eq(2025), any(Pageable.class))).thenReturn(page);

        PagedResponse<PaymentResponse> result = paymentService.getPaymentsBySchool(1L, 5, 2025, 0, 5);

        assertNotNull(result);
        assertEquals(1, result.getContent().size());
        assertEquals(10L, result.getContent().get(0).getId());
    }

    @Test
    void getSchoolAuditLogs_paginated() {
        AuditLog log = new AuditLog();
        log.setId(100L);
        log.setSchoolId(1L);
        log.setAction("STUDENT_CREATED");
        log.setLoggedAt(LocalDateTime.now());

        Page<AuditLog> page = new PageImpl<>(List.of(log), PageRequest.of(0, 10), 1);
        when(auditLogRepository.findBySchoolIdOrderByLoggedAtDesc(eq(1L), any(Pageable.class))).thenReturn(page);

        PagedResponse<AuditLogResponse> result = auditLogService.getSchoolAuditLogs(1L, 0, 10);

        assertNotNull(result);
        assertEquals(1, result.getContent().size());
        assertEquals("STUDENT_CREATED", result.getContent().get(0).getAction());
    }

    @Test
    void parentGetPaymentHistory_paginated() {
        Parent parent = Parent.builder().id(5L).name("Parent A").build();
        Student student = Student.builder().id(20L).parent(parent).build();
        parent.setStudents(List.of(student));

        Payment payment = Payment.builder().id(50L).student(student).amount(new BigDecimal("500")).status("PAID").build();
        Page<Payment> page = new PageImpl<>(List.of(payment), PageRequest.of(0, 10), 1);

        when(parentRepository.findById(5L)).thenReturn(Optional.of(parent));
        when(paymentRepository.findParentPaymentHistory(eq(List.of(20L)), isNull(), isNull(), isNull(), eq(false), any(Pageable.class))).thenReturn(page);

        PagedResponse<PaymentResponse> result = parentService.getPaymentHistory(5L, 0, 10, null, null, null, false);

        assertNotNull(result);
        assertEquals(1, result.getContent().size());
        assertEquals(50L, result.getContent().get(0).getId());
    }

    @Test
    void parentGetPaymentHistory_noStudents_returnsEmptyPage() {
        Parent parent = Parent.builder().id(5L).name("Parent A").students(Collections.emptyList()).build();

        when(parentRepository.findById(5L)).thenReturn(Optional.of(parent));
        when(studentRepository.findByParentId(5L)).thenReturn(Collections.emptyList());

        PagedResponse<PaymentResponse> result = parentService.getPaymentHistory(5L, 0, 10, null, null, null, false);

        assertNotNull(result);
        assertTrue(result.getContent().isEmpty());
        assertTrue(result.getEmpty());
    }
}
