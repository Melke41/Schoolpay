package com.schoolpay;

import com.schoolpay.dto.FeeStatusItem;
import com.schoolpay.dto.StudentFeeStatusResponse;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.model.FeeType;
import com.schoolpay.model.Payment;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.repository.FeeTypeRepository;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.service.StudentService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

class StudentServiceTest {

    private SchoolRepository schoolRepository;
    private StudentRepository studentRepository;
    private FeeTypeRepository feeTypeRepository;
    private PaymentRepository paymentRepository;
    private StudentService studentService;

    private School school;
    private Student studentWithBus;
    private Student studentWithoutBus;
    private FeeType tuitionFee;
    private FeeType busFee;
    private Payment tuitionPayment;

    @BeforeEach
    void setUp() {
        schoolRepository = Mockito.mock(SchoolRepository.class);
        studentRepository = Mockito.mock(StudentRepository.class);
        feeTypeRepository = Mockito.mock(FeeTypeRepository.class);
        paymentRepository = Mockito.mock(PaymentRepository.class);

        studentService = new StudentService(
                schoolRepository,
                studentRepository,
                feeTypeRepository,
                paymentRepository
        );

        school = new School();
        school.setId(1L);
        school.setName("Bole Community School");

        studentWithBus = Student.builder()
                .id(10L)
                .school(school)
                .fullName("Abebe Kebede")
                .grade("Grade 5")
                .parentName("Kebede Alemu")
                .parentPhone("0911223344")
                .hasBus(true)
                .isActive(true)
                .build();

        studentWithoutBus = Student.builder()
                .id(20L)
                .school(school)
                .fullName("Sara Tadesse")
                .grade("Grade 5")
                .parentName("Tadesse Gemechu")
                .parentPhone("0911556677")
                .hasBus(false)
                .isActive(true)
                .build();

        tuitionFee = FeeType.builder()
                .id(100L)
                .school(school)
                .name("Grade 5 Tuition")
                .type("TUITION")
                .amount(new BigDecimal("1500.00"))
                .academicYear("2024-2025")
                .isActive(true)
                .build();

        busFee = FeeType.builder()
                .id(101L)
                .school(school)
                .name("Bus Service")
                .type("BUS")
                .amount(new BigDecimal("500.00"))
                .academicYear("2024-2025")
                .isActive(true)
                .build();

        LocalDate now = LocalDate.now();
        tuitionPayment = Payment.builder()
                .id(50L)
                .school(school)
                .student(studentWithBus)
                .feeType(tuitionFee)
                .amount(new BigDecimal("1500.00"))
                .paymentMethod("CASH")
                .status("PAID")
                .month(now.getMonthValue())
                .year(now.getYear())
                .paidAt(LocalDateTime.now())
                .build();
    }

    @Test
    void getStudentFeeStatus_success_withBus_paidAndUnpaid() {
        when(studentRepository.findById(10L)).thenReturn(Optional.of(studentWithBus));
        when(feeTypeRepository.findBySchoolIdAndIsActiveTrue(1L)).thenReturn(List.of(tuitionFee, busFee));
        when(paymentRepository.findByStudentId(10L)).thenReturn(List.of(tuitionPayment));

        StudentFeeStatusResponse response = studentService.getStudentFeeStatus(10L, 1L);

        assertNotNull(response);
        assertEquals(10L, response.getStudentId());
        assertEquals("Abebe Kebede", response.getStudentName());
        assertTrue(response.getHasBus());

        // Should have both Tuition and Bus in currentMonthFees
        assertEquals(2, response.getCurrentMonthFees().size());

        FeeStatusItem tuitionItem = response.getCurrentMonthFees().stream()
                .filter(item -> item.getFeeTypeId().equals(100L))
                .findFirst().orElseThrow();
        assertEquals("PAID", tuitionItem.getStatus());
        assertEquals(50L, tuitionItem.getPaymentId());

        FeeStatusItem busItem = response.getCurrentMonthFees().stream()
                .filter(item -> item.getFeeTypeId().equals(101L))
                .findFirst().orElseThrow();
        assertEquals("UNPAID", busItem.getStatus());
        assertNull(busItem.getPaymentId());

        assertEquals(new BigDecimal("2000.00"), response.getTotalOwedThisMonth());
        assertEquals(new BigDecimal("1500.00"), response.getTotalPaidThisMonth());
        assertFalse(response.getFullyPaidThisMonth());
        assertEquals(1, response.getTotalPaymentsCount());
        assertEquals(new BigDecimal("1500.00"), response.getTotalPaidAllTime());
    }

    @Test
    void getStudentFeeStatus_withoutBus_busFeeFiltered() {
        when(studentRepository.findById(20L)).thenReturn(Optional.of(studentWithoutBus));
        when(feeTypeRepository.findBySchoolIdAndIsActiveTrue(1L)).thenReturn(List.of(tuitionFee, busFee));
        when(paymentRepository.findByStudentId(20L)).thenReturn(List.of());

        StudentFeeStatusResponse response = studentService.getStudentFeeStatus(20L, 1L);

        assertNotNull(response);
        assertFalse(response.getHasBus());
        // Only Tuition fee should be present because hasBus is false
        assertEquals(1, response.getCurrentMonthFees().size());
        assertEquals(100L, response.getCurrentMonthFees().get(0).getFeeTypeId());
        assertEquals("UNPAID", response.getCurrentMonthFees().get(0).getStatus());
        assertEquals(new BigDecimal("1500.00"), response.getTotalOwedThisMonth());
        assertEquals(BigDecimal.ZERO, response.getTotalPaidThisMonth());
        assertFalse(response.getFullyPaidThisMonth());
    }

    @Test
    void getStudentFeeStatus_tenantMismatch_throwsException() {
        when(studentRepository.findById(10L)).thenReturn(Optional.of(studentWithBus));

        // School ID in request is 2L, but student belongs to school 1L
        assertThrows(TenantAccessException.class, () -> studentService.getStudentFeeStatus(10L, 2L));
    }

    @Test
    void getStudentFeeStatus_studentNotFound_throwsException() {
        when(studentRepository.findById(999L)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> studentService.getStudentFeeStatus(999L, 1L));
    }
}
