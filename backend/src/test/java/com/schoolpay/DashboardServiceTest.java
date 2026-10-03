package com.schoolpay;

import com.schoolpay.dto.DashboardStatsResponse;
import com.schoolpay.model.FeeType;
import com.schoolpay.model.Payment;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.service.DashboardService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

class DashboardServiceTest {

    private StudentRepository studentRepository;
    private PaymentRepository paymentRepository;
    private DashboardService dashboardService;

    private School school;

    @BeforeEach
    void setUp() {
        studentRepository = Mockito.mock(StudentRepository.class);
        paymentRepository = Mockito.mock(PaymentRepository.class);
        dashboardService = new DashboardService(studentRepository, paymentRepository);

        school = School.builder().id(1L).name("Test School").build();
    }

    @Test
    void getDashboardStats_calculatesStatsCorrectly() {
        Student s1 = Student.builder().id(101L).fullName("Student One").school(school).isActive(true).build();
        Student s2 = Student.builder().id(102L).fullName("Student Two").school(school).isActive(true).build();
        Student s3 = Student.builder().id(103L).fullName("Student Three").school(school).isActive(false).build();

        when(studentRepository.findBySchoolId(1L)).thenReturn(List.of(s1, s2, s3));

        LocalDate now = LocalDate.now();
        int currentMonth = now.getMonthValue();
        int currentYear = now.getYear();

        FeeType tuition = FeeType.builder().id(1L).name("Tuition").type("TUITION").school(school).build();
        FeeType bus = FeeType.builder().id(2L).name("Bus").type("BUS").school(school).build();

        Payment p1 = Payment.builder()
                .id(1L)
                .student(s1)
                .feeType(tuition)
                .school(school)
                .amount(new BigDecimal("1500.00"))
                .status("PAID")
                .paymentMethod("CASH")
                .month(currentMonth)
                .year(currentYear)
                .paidAt(LocalDateTime.now().minusHours(2))
                .build();

        Payment p2 = Payment.builder()
                .id(2L)
                .student(s1)
                .feeType(bus)
                .school(school)
                .amount(new BigDecimal("500.00"))
                .status("PAID")
                .paymentMethod("CASH")
                .month(currentMonth)
                .year(currentYear)
                .paidAt(LocalDateTime.now().minusHours(1))
                .build();

        when(paymentRepository.findBySchoolId(1L)).thenReturn(List.of(p1, p2));

        DashboardStatsResponse stats = dashboardService.getDashboardStats(1L);

        assertNotNull(stats);
        assertEquals(3L, stats.getTotalStudents());
        assertEquals(2L, stats.getActiveStudents());
        assertEquals(new BigDecimal("2000.00"), stats.getCollectedThisMonth());
        // activeStudents(2) - distinctStudentsPaidThisMonth(s1 => 1) = 1
        assertEquals(1L, stats.getUnpaidThisMonth());
        assertEquals(new BigDecimal("1500.00"), stats.getTuitionCollected());
        assertEquals(new BigDecimal("500.00"), stats.getBusCollected());

        // Trend must have exactly 6 months
        assertNotNull(stats.getLast6MonthsTrend());
        assertEquals(6, stats.getLast6MonthsTrend().size());

        // Recent payments must contain both payments
        assertNotNull(stats.getRecentPayments());
        assertEquals(2, stats.getRecentPayments().size());
        assertEquals("Student One", stats.getRecentPayments().get(0).getStudentName());
    }
}
