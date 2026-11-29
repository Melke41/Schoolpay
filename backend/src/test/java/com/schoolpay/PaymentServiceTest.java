package com.schoolpay;

import com.schoolpay.dto.PaymentResponse;
import com.schoolpay.dto.PaymentSummaryResponse;
import com.schoolpay.dto.RecordCashPaymentRequest;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.model.Admin;
import com.schoolpay.model.FeeType;
import com.schoolpay.model.Payment;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.repository.FeeTypeRepository;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.PaymentStatusHistoryRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.service.PaymentService;
import com.schoolpay.service.PaymentStateMachine;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class PaymentServiceTest {

    private PaymentRepository paymentRepository;
    private PaymentStatusHistoryRepository paymentStatusHistoryRepository;
    private StudentRepository studentRepository;
    private FeeTypeRepository feeTypeRepository;
    private AdminRepository adminRepository;
    private com.schoolpay.service.NotificationService notificationService;
    private PaymentStateMachine paymentStateMachine;
    private PaymentService paymentService;

    private School school;
    private Student student;
    private FeeType feeType;
    private Admin admin;

    @BeforeEach
    void setUp() {
        paymentRepository = Mockito.mock(PaymentRepository.class);
        paymentStatusHistoryRepository = Mockito.mock(PaymentStatusHistoryRepository.class);
        studentRepository = Mockito.mock(StudentRepository.class);
        feeTypeRepository = Mockito.mock(FeeTypeRepository.class);
        adminRepository = Mockito.mock(AdminRepository.class);
        notificationService = Mockito.mock(com.schoolpay.service.NotificationService.class);

        paymentStateMachine = new PaymentStateMachine(paymentRepository, paymentStatusHistoryRepository);

        paymentService = new PaymentService(paymentRepository, studentRepository, feeTypeRepository, adminRepository, notificationService);
        org.springframework.test.util.ReflectionTestUtils.setField(paymentService, "paymentStateMachine", paymentStateMachine);

        school = School.builder().id(10L).name("Test School").build();

        student = Student.builder()
                .id(1L)
                .fullName("Abebe Kebede")
                .grade("Grade 5")
                .school(school)
                .isActive(true)
                .build();

        feeType = FeeType.builder()
                .id(2L)
                .name("Monthly Tuition")
                .amount(new BigDecimal("1500.00"))
                .type("TUITION")
                .school(school)
                .isActive(true)
                .build();

        admin = Admin.builder()
                .id(5L)
                .name("School Admin")
                .school(school)
                .role("SCHOOL_ADMIN")
                .build();
    }

    @Test
    void recordCashPayment_whenValid_savesAndReturnsPayment() {
        RecordCashPaymentRequest request = RecordCashPaymentRequest.builder()
                .studentId(1L)
                .feeTypeId(2L)
                .month(7)
                .year(2025)
                .build();

        when(studentRepository.findById(1L)).thenReturn(Optional.of(student));
        when(feeTypeRepository.findById(2L)).thenReturn(Optional.of(feeType));
        when(paymentRepository.existsByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(1L, 2L, 7, 2025, "PAID"))
                .thenReturn(false);
        when(adminRepository.findById(5L)).thenReturn(Optional.of(admin));

        when(paymentRepository.save(any(Payment.class))).thenAnswer(invocation -> {
            Payment p = invocation.getArgument(0);
            if (p.getId() == null) {
                p.setId(100L);
            }
            return p;
        });
        when(paymentStatusHistoryRepository.save(any(com.schoolpay.model.PaymentStatusHistory.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        PaymentResponse response = paymentService.recordCashPayment(request, 10L, 5L);

        assertNotNull(response);
        assertEquals(100L, response.getId());
        assertEquals("Abebe Kebede", response.getStudentName());
        assertEquals("Grade 5", response.getStudentGrade());
        assertEquals("Monthly Tuition", response.getFeeTypeName());
        assertEquals(new BigDecimal("1500.00"), response.getAmount());
        assertEquals("PAID", response.getStatus());
        assertEquals("CASH", response.getPaymentMethod());
        assertEquals("School Admin", response.getRecordedByName());
        verify(paymentRepository, times(2)).save(any(Payment.class));
        verify(paymentStatusHistoryRepository, times(1)).save(argThat(h ->
                h.getPayment() != null
                && "PENDING".equals(h.getFromStatus())
                && "PAID".equals(h.getToStatus())
                && com.schoolpay.model.PaymentTransitionSource.ADMIN.name().equals(h.getSource())
        ));
    }

    @Test
    void recordCashPayment_whenStudentNotFound_throwsResourceNotFound() {
        RecordCashPaymentRequest request = RecordCashPaymentRequest.builder()
                .studentId(999L)
                .feeTypeId(2L)
                .month(7)
                .year(2025)
                .build();

        when(studentRepository.findById(999L)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () ->
                paymentService.recordCashPayment(request, 10L, 5L));
    }

    @Test
    void recordCashPayment_whenStudentDifferentSchool_throwsTenantAccess() {
        School otherSchool = School.builder().id(99L).build();
        Student foreignStudent = Student.builder().id(2L).school(otherSchool).build();

        RecordCashPaymentRequest request = RecordCashPaymentRequest.builder()
                .studentId(2L)
                .feeTypeId(2L)
                .month(7)
                .year(2025)
                .build();

        when(studentRepository.findById(2L)).thenReturn(Optional.of(foreignStudent));

        assertThrows(TenantAccessException.class, () ->
                paymentService.recordCashPayment(request, 10L, 5L));
    }

    @Test
    void recordCashPayment_whenFeeTypeInactive_throwsRuntimeException() {
        FeeType inactiveFee = FeeType.builder()
                .id(3L)
                .name("Old Fee")
                .school(school)
                .isActive(false)
                .build();

        RecordCashPaymentRequest request = RecordCashPaymentRequest.builder()
                .studentId(1L)
                .feeTypeId(3L)
                .month(7)
                .year(2025)
                .build();

        when(studentRepository.findById(1L)).thenReturn(Optional.of(student));
        when(feeTypeRepository.findById(3L)).thenReturn(Optional.of(inactiveFee));

        RuntimeException ex = assertThrows(RuntimeException.class, () ->
                paymentService.recordCashPayment(request, 10L, 5L));
        assertEquals("Fee type is not active", ex.getMessage());
    }

    @Test
    void recordCashPayment_whenDuplicatePaid_throwsRuntimeException() {
        RecordCashPaymentRequest request = RecordCashPaymentRequest.builder()
                .studentId(1L)
                .feeTypeId(2L)
                .month(7)
                .year(2025)
                .build();

        when(studentRepository.findById(1L)).thenReturn(Optional.of(student));
        when(feeTypeRepository.findById(2L)).thenReturn(Optional.of(feeType));
        when(paymentRepository.existsByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(1L, 2L, 7, 2025, "PAID"))
                .thenReturn(true);

        RuntimeException ex = assertThrows(RuntimeException.class, () ->
                paymentService.recordCashPayment(request, 10L, 5L));
        assertEquals("Payment already recorded for student in this month", ex.getMessage());
    }

    @Test
    void getMonthlyPaymentSummary_calculatesCorrectTotals() {
        Payment p1 = Payment.builder()
                .school(school)
                .amount(new BigDecimal("1500.00"))
                .status("PAID")
                .month(7)
                .year(2025)
                .build();

        Payment p2 = Payment.builder()
                .school(school)
                .amount(new BigDecimal("2000.00"))
                .status("PAID")
                .month(7)
                .year(2025)
                .build();

        Payment pOtherMonth = Payment.builder()
                .school(school)
                .amount(new BigDecimal("1200.00"))
                .status("PAID")
                .month(8)
                .year(2025)
                .build();

        when(paymentRepository.getMonthlySummaryAggregated(10L, 7, 2025))
                .thenReturn(List.<Object[]>of(new Object[]{2L, new BigDecimal("3500.00")}));

        PaymentSummaryResponse summary = paymentService.getMonthlyPaymentSummary(10L, 7, 2025);

        assertNotNull(summary);
        assertEquals(7, summary.getMonth());
        assertEquals(2025, summary.getYear());
        assertEquals(2L, summary.getTotalPaidCount());
        assertEquals(new BigDecimal("3500.00"), summary.getTotalAmountCollected());
        assertEquals(10L, summary.getSchoolId());
    }
}
