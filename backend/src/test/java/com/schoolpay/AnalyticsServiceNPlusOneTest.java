package com.schoolpay;

import com.schoolpay.dto.SchoolAnalyticsResponse;
import com.schoolpay.dto.SystemAnalyticsResponse;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.repository.SubscriptionRepository;
import com.schoolpay.service.AnalyticsService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.data.domain.Pageable;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AnalyticsServiceNPlusOneTest {

    private PaymentRepository paymentRepository;
    private StudentRepository studentRepository;
    private SchoolRepository schoolRepository;
    private SubscriptionRepository subscriptionRepository;
    private AnalyticsService analyticsService;

    @BeforeEach
    void setUp() {
        paymentRepository = Mockito.mock(PaymentRepository.class);
        studentRepository = Mockito.mock(StudentRepository.class);
        schoolRepository = Mockito.mock(SchoolRepository.class);
        subscriptionRepository = Mockito.mock(SubscriptionRepository.class);

        analyticsService = new AnalyticsService();
        ReflectionTestUtils.setField(analyticsService, "paymentRepository", paymentRepository);
        ReflectionTestUtils.setField(analyticsService, "studentRepository", studentRepository);
        ReflectionTestUtils.setField(analyticsService, "schoolRepository", schoolRepository);
        ReflectionTestUtils.setField(analyticsService, "subscriptionRepository", subscriptionRepository);
    }

    @Test
    void getSchoolAnalytics_usesBulkAggregationsWithoutLooping() {
        Long schoolId = 1L;
        Integer year = 2026;

        School school = new School();
        school.setId(schoolId);
        school.setName("Test Academy");
        when(schoolRepository.findById(schoolId)).thenReturn(Optional.of(school));
        when(studentRepository.countBySchoolIdAndIsActiveTrue(schoolId)).thenReturn(100L);
        when(paymentRepository.countDistinctStudentsPaid(eq(schoolId), anyInt(), eq(year))).thenReturn(80L);
        when(paymentRepository.getTotalCollectedByMonth(eq(schoolId), anyInt(), eq(year))).thenReturn(new BigDecimal("50000"));

        List<Object[]> monthlyTotals = Arrays.asList(new Object[][]{
                { 1, 10L, new BigDecimal("10000"), 10L },
                { 2, 20L, new BigDecimal("20000"), 18L }
        });
        when(paymentRepository.getMonthlyTotals(schoolId, year)).thenReturn(monthlyTotals);

        List<Object[]> feeBreakdown = Arrays.asList(new Object[][]{
                { 1L, "Tuition", "TUITION", 30L, new BigDecimal("30000") }
        });
        when(paymentRepository.getFeeTypeBreakdown(schoolId, year)).thenReturn(feeBreakdown);

        List<Object[]> methodBreakdown = Arrays.asList(new Object[][]{
                { "TELEBIRR", 25L, new BigDecimal("25000") }
        });
        when(paymentRepository.getMethodBreakdown(schoolId, year)).thenReturn(methodBreakdown);

        Student student = new Student();
        student.setId(50L);
        student.setFullName("Abebe Bikila");
        student.setGrade("Grade 5");
        when(paymentRepository.findStudentsWithUnpaidFees(eq(schoolId), anyInt(), eq(year), any(Pageable.class)))
                .thenReturn(List.of(student));

        List<Object[]> peakDays = Arrays.asList(new Object[][]{
                { 15, 12L, new BigDecimal("12000") }
        });
        when(paymentRepository.getPeakPaymentDays(schoolId, year)).thenReturn(peakDays);

        SchoolAnalyticsResponse response = analyticsService.getSchoolAnalytics(schoolId, year);

        assertNotNull(response);
        assertEquals(100L, response.getTotalActiveStudents());
        assertEquals(80L, response.getTotalStudentsPaidThisMonth());
        assertEquals(80.0, response.getCollectionRateThisMonth());
        assertEquals(new BigDecimal("50000"), response.getTotalCollectedThisMonth());
        assertEquals(12, response.getMonthlyTrend().size());
        assertEquals(1, response.getFeeTypeBreakdown().size());
        assertEquals(1, response.getMethodBreakdown().size());
        assertEquals(1, response.getTopUnpaidStudents().size());
        assertEquals(1, response.getPeakPaymentDays().size());

        // Verify bulk aggregation calls
        verify(paymentRepository).getMonthlyTotals(schoolId, year);
        verify(paymentRepository).getFeeTypeBreakdown(schoolId, year);
        verify(paymentRepository).getMethodBreakdown(schoolId, year);
        verify(paymentRepository).findStudentsWithUnpaidFees(eq(schoolId), anyInt(), eq(year), any(Pageable.class));
        verify(paymentRepository).getPeakPaymentDays(schoolId, year);
    }

    @Test
    void getSystemAnalytics_usesBulkAggregations() {
        Integer year = 2026;

        when(schoolRepository.count()).thenReturn(10L);
        when(schoolRepository.countBySubscriptionStatus("ACTIVE")).thenReturn(7L);
        when(schoolRepository.countBySubscriptionStatus("TRIAL")).thenReturn(2L);
        when(studentRepository.countByIsActiveTrue()).thenReturn(1500L);

        List<Object[]> systemMonthly = Arrays.asList(new Object[][]{
                { 1, 50L, new BigDecimal("100000") }
        });
        when(paymentRepository.getSystemMonthlyTotals(year)).thenReturn(systemMonthly);
        when(subscriptionRepository.findByBillingYear(year)).thenReturn(Collections.emptyList());

        SystemAnalyticsResponse response = analyticsService.getSystemAnalytics(year);

        assertNotNull(response);
        assertEquals(10L, response.getTotalSchools());
        assertEquals(7L, response.getActiveSchoolsCount());
        assertEquals(2L, response.getTrialSchoolsCount());
        assertEquals(1500L, response.getTotalStudents());
        assertEquals(12, response.getSystemMonthlyTrend().size());
        assertEquals(new BigDecimal("100000"), response.getTotalVolumeThisYear());
        assertEquals(50L, response.getTotalPaymentsThisYear());

        verify(paymentRepository).getSystemMonthlyTotals(year);
        verify(schoolRepository).countBySubscriptionStatus("ACTIVE");
        verify(schoolRepository).countBySubscriptionStatus("TRIAL");
        verify(studentRepository).countByIsActiveTrue();
    }
}
