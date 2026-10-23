package com.schoolpay;

import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

public class PostgreSqlRepositoryTest extends AbstractPostgresIT {

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private SubscriptionRepository subscriptionRepository;

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired
    private FeeTypeRepository feeTypeRepository;

    private School school;
    private Student student1;
    private Student student2;
    private FeeType tuitionFee;
    private FeeType transportFee;

    @BeforeEach
    void setUpTestData() {
        // Create School
        school = new School();
        school.setName("Postgres Test School " + System.currentTimeMillis());
        school.setPhone("091100" + (System.currentTimeMillis() % 10000));
        school.setAddress("Addis Ababa");
        school.setSubscriptionStatus("ACTIVE");
        school = schoolRepository.save(school);

        // Create Students
        student1 = Student.builder()
                .fullName("Abebe Bikila")
                .grade("Grade 10")
                .parentName("Bikila Demo")
                .parentPhone("0911223344")
                .school(school)
                .isActive(true)
                .build();
        student1 = studentRepository.save(student1);

        student2 = Student.builder()
                .fullName("Derartu Tulu")
                .grade("Grade 11")
                .parentName("Tulu Demo")
                .parentPhone("0911556677")
                .school(school)
                .isActive(true)
                .build();
        student2 = studentRepository.save(student2);

        // Create FeeTypes
        tuitionFee = new FeeType();
        tuitionFee.setName("Tuition Fee");
        tuitionFee.setType("TUITION");
        tuitionFee.setAmount(new BigDecimal("3000.00"));
        tuitionFee.setAcademicYear("2025/2026");
        tuitionFee.setSchool(school);
        tuitionFee.setIsActive(true);
        tuitionFee = feeTypeRepository.save(tuitionFee);

        transportFee = new FeeType();
        transportFee.setName("Transport Fee");
        transportFee.setType("BUS");
        transportFee.setAmount(new BigDecimal("1500.00"));
        transportFee.setAcademicYear("2025/2026");
        transportFee.setSchool(school);
        transportFee.setIsActive(true);
        transportFee = feeTypeRepository.save(transportFee);
    }

    @Test
    @DisplayName("Verify real PostgreSQL aggregation queries: getMonthlyTotals, getFeeTypeBreakdown, getMethodBreakdown, getPeakPaymentDays")
    void testPaymentAggregationQueriesInPostgreSQL() {
        int year = 2026;

        // Payment 1: student 1, month 5, day 10, TELEBIRR, tuition 3000
        Payment p1 = Payment.builder()
                .school(school)
                .student(student1)
                .feeType(tuitionFee)
                .amount(new BigDecimal("3000.00"))
                .paymentMethod("TELEBIRR")
                .status("PAID")
                .txRef("TX-PG-001-" + System.nanoTime())
                .month(5)
                .year(year)
                .paidAt(LocalDateTime.of(year, 5, 10, 14, 30))
                .build();
        paymentRepository.save(p1);

        // Payment 2: student 2, month 5, day 10, CBE_BIRR, tuition 3000
        Payment p2 = Payment.builder()
                .school(school)
                .student(student2)
                .feeType(tuitionFee)
                .amount(new BigDecimal("3000.00"))
                .paymentMethod("CBE_BIRR")
                .status("PAID")
                .txRef("TX-PG-002-" + System.nanoTime())
                .month(5)
                .year(year)
                .paidAt(LocalDateTime.of(year, 5, 10, 16, 0))
                .build();
        paymentRepository.save(p2);

        // Payment 3: student 1, month 6, day 15, TELEBIRR, transport 1500
        Payment p3 = Payment.builder()
                .school(school)
                .student(student1)
                .feeType(transportFee)
                .amount(new BigDecimal("1500.00"))
                .paymentMethod("TELEBIRR")
                .status("PAID")
                .txRef("TX-PG-003-" + System.nanoTime())
                .month(6)
                .year(year)
                .paidAt(LocalDateTime.of(year, 6, 15, 10, 0))
                .build();
        paymentRepository.save(p3);

        // 1. Test getMonthlyTotals
        List<Object[]> monthlyTotals = paymentRepository.getMonthlyTotals(school.getId(), year);
        assertNotNull(monthlyTotals);
        assertEquals(2, monthlyTotals.size(), "Should have aggregation rows for month 5 and month 6");

        // Month 5 row: month, count(p), sum(amount), distinct students
        Object[] rowMonth5 = monthlyTotals.get(0);
        assertEquals(5, ((Number) rowMonth5[0]).intValue());
        assertEquals(2L, ((Number) rowMonth5[1]).longValue());
        assertEquals(0, new BigDecimal("6000.00").compareTo(new BigDecimal(rowMonth5[2].toString())));
        assertEquals(2L, ((Number) rowMonth5[3]).longValue());

        // Month 6 row
        Object[] rowMonth6 = monthlyTotals.get(1);
        assertEquals(6, ((Number) rowMonth6[0]).intValue());
        assertEquals(1L, ((Number) rowMonth6[1]).longValue());
        assertEquals(0, new BigDecimal("1500.00").compareTo(new BigDecimal(rowMonth6[2].toString())));
        assertEquals(1L, ((Number) rowMonth6[3]).longValue());

        // 2. Test getFeeTypeBreakdown
        List<Object[]> feeBreakdown = paymentRepository.getFeeTypeBreakdown(school.getId(), year);
        assertNotNull(feeBreakdown);
        assertEquals(2, feeBreakdown.size());

        // 3. Test getMethodBreakdown
        List<Object[]> methodBreakdown = paymentRepository.getMethodBreakdown(school.getId(), year);
        assertNotNull(methodBreakdown);
        assertEquals(2, methodBreakdown.size());
        boolean hasTelebirr = methodBreakdown.stream().anyMatch(row -> "TELEBIRR".equals(row[0]) && ((Number) row[1]).longValue() == 2L);
        boolean hasCbe = methodBreakdown.stream().anyMatch(row -> "CBE_BIRR".equals(row[0]) && ((Number) row[1]).longValue() == 1L);
        assertTrue(hasTelebirr, "TELEBIRR should have 2 payments");
        assertTrue(hasCbe, "CBE_BIRR should have 1 payment");

        // 4. Test getPeakPaymentDays (verifies PostgreSQL EXTRACT/DAY function)
        List<Object[]> peakDays = paymentRepository.getPeakPaymentDays(school.getId(), year);
        assertNotNull(peakDays);
        assertFalse(peakDays.isEmpty());
        // Day 10 had 2 payments, Day 15 had 1 payment -> Day 10 should be first due to ORDER BY COUNT(p) DESC
        assertEquals(10, ((Number) peakDays.get(0)[0]).intValue());
        assertEquals(2L, ((Number) peakDays.get(0)[1]).longValue());
    }

    @Test
    @DisplayName("Verify duplicate payment check in PostgreSQL")
    void testDuplicatePaymentCheck() {
        int month = 7;
        int year = 2026;

        assertFalse(paymentRepository.existsByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(
                student1.getId(), tuitionFee.getId(), month, year, "PAID"));

        Payment payment = Payment.builder()
                .school(school)
                .student(student1)
                .feeType(tuitionFee)
                .amount(new BigDecimal("3000.00"))
                .paymentMethod("TELEBIRR")
                .status("PAID")
                .txRef("TX-DUP-" + System.nanoTime())
                .month(month)
                .year(year)
                .paidAt(LocalDateTime.now())
                .build();
        paymentRepository.save(payment);

        assertTrue(paymentRepository.existsByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(
                student1.getId(), tuitionFee.getId(), month, year, "PAID"));

        Optional<Payment> found = paymentRepository.findFirstByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(
                student1.getId(), tuitionFee.getId(), month, year, "PAID");
        assertTrue(found.isPresent());
        assertEquals("PAID", found.get().getStatus());
    }

    @Test
    @DisplayName("Verify unique constraint on subscription_tx_ref in PostgreSQL")
    void testUniqueConstraintOnSubscriptionTxRef() {
        String uniqueTxRef = "SPY-UNIQUE-TXREF-" + System.nanoTime();

        Subscription s1 = new Subscription();
        s1.setSchool(school);
        s1.setAmount(new BigDecimal("2000.00"));
        s1.setStatus("PAID");
        s1.setBillingMonth(1);
        s1.setBillingYear(2026);
        s1.setDueDate(LocalDate.of(2026, 1, 31));
        s1.setSubscriptionTxRef(uniqueTxRef);
        subscriptionRepository.saveAndFlush(s1);

        Subscription s2 = new Subscription();
        s2.setSchool(school);
        s2.setAmount(new BigDecimal("2000.00"));
        s2.setStatus("PAID");
        s2.setBillingMonth(2);
        s2.setBillingYear(2026);
        s2.setDueDate(LocalDate.of(2026, 2, 28));
        s2.setSubscriptionTxRef(uniqueTxRef); // Duplicate tx_ref!

        assertThrows(DataIntegrityViolationException.class, () -> {
            subscriptionRepository.saveAndFlush(s2);
        }, "Inserting duplicate subscription_tx_ref must violate unique constraint");
    }
}
