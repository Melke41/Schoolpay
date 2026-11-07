package com.schoolpay;

import com.schoolpay.dto.MonthlyReportData;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.service.ReportService;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

class ReportServiceTest {

    private SchoolRepository schoolRepository;
    private AdminRepository adminRepository;
    private PaymentRepository paymentRepository;
    private StudentRepository studentRepository;
    private FeeTypeRepository feeTypeRepository;
    private ReportService reportService;

    private School school;
    private Admin admin;
    private Student student1;
    private Student student2;
    private FeeType tuitionFee;
    private FeeType busFee;
    private Payment payment1;

    @BeforeEach
    void setUp() {
        schoolRepository = Mockito.mock(SchoolRepository.class);
        adminRepository = Mockito.mock(AdminRepository.class);
        paymentRepository = Mockito.mock(PaymentRepository.class);
        studentRepository = Mockito.mock(StudentRepository.class);
        feeTypeRepository = Mockito.mock(FeeTypeRepository.class);
        SubscriptionRepository subscriptionRepository = Mockito.mock(SubscriptionRepository.class);

        reportService = new ReportService(
                schoolRepository,
                adminRepository,
                paymentRepository,
                studentRepository,
                feeTypeRepository,
                subscriptionRepository,
                new com.schoolpay.util.PdfReportBuilder()
        );

        school = new School();
        school.setId(1L);
        school.setName("Bole Community School");
        school.setCalendarType(CalendarType.GREGORIAN);

        admin = new Admin();
        admin.setId(2L);
        admin.setName("Abebe Admin");

        student1 = new Student();
        student1.setId(10L);
        student1.setSchool(school);
        student1.setFullName("Student One");
        student1.setGrade("Grade 5");
        student1.setParentName("Parent One");
        student1.setParentPhone("0911000001");
        student1.setIsActive(true);

        student2 = new Student();
        student2.setId(20L);
        student2.setSchool(school);
        student2.setFullName("Student Two");
        student2.setGrade("Grade 6");
        student2.setParentName("Parent Two");
        student2.setParentPhone("0911000002");
        student2.setIsActive(true);

        tuitionFee = new FeeType();
        tuitionFee.setId(100L);
        tuitionFee.setName("Grade 5 Tuition");
        tuitionFee.setType("TUITION");
        tuitionFee.setAmount(new BigDecimal("1500.00"));
        tuitionFee.setIsActive(true);

        busFee = new FeeType();
        busFee.setId(101L);
        busFee.setName("Bus Service");
        busFee.setType("BUS");
        busFee.setAmount(new BigDecimal("500.00"));
        busFee.setIsActive(true);

        payment1 = new Payment();
        payment1.setId(1L);
        payment1.setSchool(school);
        payment1.setStudent(student1);
        payment1.setFeeType(tuitionFee);
        payment1.setAmount(new BigDecimal("1500.00"));
        payment1.setPaymentMethod("CASH");
        payment1.setStatus("PAID");
        payment1.setMonth(10);
        payment1.setYear(2025);
        payment1.setPaidAt(LocalDateTime.of(2025, 10, 4, 10, 30));
        payment1.setRecordedBy(admin);
    }

    @Test
    void buildReportData_success() {
        when(schoolRepository.findById(1L)).thenReturn(Optional.of(school));
        when(adminRepository.findById(2L)).thenReturn(Optional.of(admin));
        when(paymentRepository.findBySchoolIdAndMonthAndYear(1L, 10, 2025)).thenReturn(List.of(payment1));
        when(feeTypeRepository.findBySchoolIdAndIsActiveTrue(1L)).thenReturn(List.of(tuitionFee, busFee));
        when(studentRepository.findBySchoolIdAndIsActiveTrue(1L)).thenReturn(List.of(student1, student2));

        MonthlyReportData data = reportService.buildReportData(1L, 10, 2025, 2L);

        assertNotNull(data);
        assertEquals("Bole Community School", data.getSchoolName());
        assertEquals("October", data.getMonthName());
        assertEquals("Abebe Admin", data.getGeneratedBy());
        assertEquals(1, data.getPayments().size());
        assertEquals(new BigDecimal("1500.00"), data.getGrandTotal());

        // Student 1 paid tuition, but not bus -> outstanding for bus
        // Student 2 paid neither -> outstanding for tuition and bus
        assertEquals(2, data.getOutstandingStudents().size());
        assertEquals(2, data.getFeeTypeSummaries().size());
    }

    @Test
    void buildReportData_ethiopianCalendar_returnsEthiopianMonthName() {
        school.setCalendarType(CalendarType.ETHIOPIAN);
        when(schoolRepository.findById(1L)).thenReturn(Optional.of(school));
        when(adminRepository.findById(2L)).thenReturn(Optional.of(admin));
        when(paymentRepository.findBySchoolIdAndMonthAndYear(1L, 1, 2017)).thenReturn(List.of(payment1));
        when(feeTypeRepository.findBySchoolIdAndIsActiveTrue(1L)).thenReturn(List.of(tuitionFee, busFee));
        when(studentRepository.findBySchoolIdAndIsActiveTrue(1L)).thenReturn(List.of(student1, student2));

        MonthlyReportData data = reportService.buildReportData(1L, 1, 2017, 2L);

        assertNotNull(data);
        assertEquals("Meskerem", data.getMonthName());
    }

    @Test
    void generateExcelReport_createsThreeSheets() throws Exception {
        when(schoolRepository.findById(1L)).thenReturn(Optional.of(school));
        when(adminRepository.findById(2L)).thenReturn(Optional.of(admin));
        when(paymentRepository.findBySchoolIdAndMonthAndYear(1L, 10, 2025)).thenReturn(List.of(payment1));
        when(feeTypeRepository.findBySchoolIdAndIsActiveTrue(1L)).thenReturn(List.of(tuitionFee, busFee));
        when(feeTypeRepository.findBySchoolId(1L)).thenReturn(List.of(tuitionFee, busFee));
        when(studentRepository.findBySchoolIdAndIsActiveTrue(1L)).thenReturn(List.of(student1, student2));

        byte[] excelBytes = reportService.generateExcelReport(1L, 10, 2025, 2L);

        assertNotNull(excelBytes);
        assertTrue(excelBytes.length > 0);

        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(excelBytes))) {
            assertEquals(3, wb.getNumberOfSheets());
            assertNotNull(wb.getSheet("Payment Records"));
            assertNotNull(wb.getSheet("Summary"));
            assertNotNull(wb.getSheet("Outstanding Fees"));
        }
    }

    @Test
    void buildReportData_schoolNotFound() {
        when(schoolRepository.findById(999L)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class, () -> reportService.buildReportData(999L, 10, 2025, 2L));
    }
}
