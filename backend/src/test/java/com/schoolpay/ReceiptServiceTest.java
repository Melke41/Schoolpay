package com.schoolpay;

import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.model.Admin;
import com.schoolpay.model.FeeType;
import com.schoolpay.model.Payment;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.service.ReceiptService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ReceiptServiceTest {

    private PaymentRepository paymentRepository;
    private ReceiptService receiptService;

    private School school;
    private Student student;
    private FeeType feeType;
    private Admin admin;
    private Payment payment;

    @BeforeEach
    void setUp() {
        paymentRepository = Mockito.mock(PaymentRepository.class);
        receiptService = new ReceiptService(paymentRepository);

        school = new School();
        school.setId(1L);
        school.setName("Bole Community School");
        school.setAddress("Addis Ababa, Bole");
        school.setPhone("0911000001");

        student = new Student();
        student.setId(10L);
        student.setSchool(school);
        student.setFullName("Abebe Kebede");
        student.setGrade("Grade 5");
        student.setParentName("Kebede Alemu");
        student.setParentPhone("0911223344");

        feeType = new FeeType();
        feeType.setId(5L);
        feeType.setName("Grade 5 Tuition");
        feeType.setType("TUITION");
        feeType.setAcademicYear("2024-2025");

        admin = new Admin();
        admin.setId(2L);
        admin.setName("Admin User");

        payment = new Payment();
        payment.setId(42L);
        payment.setSchool(school);
        payment.setStudent(student);
        payment.setFeeType(feeType);
        payment.setRecordedBy(admin);
        payment.setAmount(new BigDecimal("450.00"));
        payment.setPaymentMethod("CASH");
        payment.setMonth(10);
        payment.setYear(2025);
        payment.setPaidAt(LocalDateTime.of(2025, 10, 4, 10, 32));
    }

    @Test
    void generateReceipt_success() {
        when(paymentRepository.findByIdAndSchoolId(42L, 1L)).thenReturn(Optional.of(payment));

        byte[] pdf = receiptService.generateReceipt(42L, 1L);

        assertNotNull(pdf);
        assertTrue(pdf.length > 0);
        // Check standard PDF magic bytes: %PDF
        String header = new String(pdf, 0, Math.min(pdf.length, 10), StandardCharsets.ISO_8859_1);
        assertTrue(header.startsWith("%PDF"), "PDF byte array should start with %PDF header");
    }

    @Test
    void generateReceipt_tenantMismatch() {
        when(paymentRepository.findById(42L)).thenReturn(Optional.of(payment));

        // Requesting with different school ID: 2L
        assertThrows(TenantAccessException.class, () -> receiptService.generateReceipt(42L, 2L));
    }

    @Test
    void generateReceipt_paymentNotFound() {
        when(paymentRepository.findById(999L)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> receiptService.generateReceipt(999L, 1L));
    }
}
