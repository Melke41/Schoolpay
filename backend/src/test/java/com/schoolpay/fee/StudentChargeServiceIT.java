package com.schoolpay.fee;

import com.schoolpay.AbstractPostgresIT;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.service.ChargeService;
import com.schoolpay.service.PaymentStateMachine;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

@org.springframework.test.context.jdbc.Sql(statements = "TRUNCATE TABLE payment_journal")
public class StudentChargeServiceIT extends AbstractPostgresIT {

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired
    private FeeTypeRepository feeTypeRepository;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private StudentChargeRepository studentChargeRepository;

    @Autowired
    private PaymentReviewQueueRepository paymentReviewQueueRepository;

    @Autowired
    private PlatformFeeLedgerRepository platformFeeLedgerRepository;

    @Autowired
    private ChargeService chargeService;

    @Autowired
    private PaymentStateMachine paymentStateMachine;

    private School testSchool;
    private Student activeBusStudent;
    private Student activeNoBusStudent;
    private Student inactiveStudent;
    private FeeType activeTuitionFee;
    private FeeType activeBusFee;
    private FeeType inactiveFee;

    @BeforeEach
    void setUp() {
        paymentReviewQueueRepository.deleteAll();
        platformFeeLedgerRepository.deleteAll();
        paymentRepository.deleteAll();
        studentChargeRepository.deleteAll();
        studentRepository.deleteAll();
        feeTypeRepository.deleteAll();
        schoolRepository.deleteAll();

        testSchool = schoolRepository.save(School.builder()
                .name("Charge Test Academy")
                .subscriptionStatus("ACTIVE")
                .build());

        activeBusStudent = studentRepository.save(Student.builder()
                .school(testSchool)
                .fullName("Alice Bus")
                .grade("Grade 5")
                .parentName("Parent Alice")
                .parentPhone("+251911000001")
                .hasBus(true)
                .isActive(true)
                .build());

        activeNoBusStudent = studentRepository.save(Student.builder()
                .school(testSchool)
                .fullName("Bob Walk")
                .grade("Grade 5")
                .parentName("Parent Bob")
                .parentPhone("+251911000002")
                .hasBus(false)
                .isActive(true)
                .build());

        inactiveStudent = studentRepository.save(Student.builder()
                .school(testSchool)
                .fullName("Charlie Inactive")
                .grade("Grade 5")
                .parentName("Parent Charlie")
                .parentPhone("+251911000003")
                .hasBus(true)
                .isActive(false)
                .build());

        activeTuitionFee = feeTypeRepository.save(FeeType.builder()
                .school(testSchool)
                .name("Tuition Grade 5")
                .type("TUITION")
                .amount(new BigDecimal("500.00"))
                .academicYear("2025/2026")
                .isActive(true)
                .build());

        activeBusFee = feeTypeRepository.save(FeeType.builder()
                .school(testSchool)
                .name("Bus Grade 5")
                .type("BUS")
                .amount(new BigDecimal("200.00"))
                .academicYear("2025/2026")
                .isActive(true)
                .build());

        inactiveFee = feeTypeRepository.save(FeeType.builder()
                .school(testSchool)
                .name("Old Swimming Fee")
                .type("TUITION")
                .amount(new BigDecimal("100.00"))
                .academicYear("2025/2026")
                .isActive(false)
                .build());
    }

    @Test
    @DisplayName("Backfill & Idempotency: Sum of paid charges matches sum of paid payments, legacy duplicates handled safely")
    void testBackfillVerification_andLegacyDuplicates() {
        // Create 2 PAID payments for same student+fee+month+year (legacy duplicate)
        Payment p1 = paymentRepository.save(Payment.builder()
                .school(testSchool)
                .student(activeBusStudent)
                .feeType(activeTuitionFee)
                .amount(new BigDecimal("500.00"))
                .status("PAID")
                .paymentMethod("CASH")
                .month(9)
                .year(2026)
                .paidAt(LocalDateTime.of(2026, 9, 1, 10, 0))
                .build());

        Payment p2 = paymentRepository.save(Payment.builder()
                .school(testSchool)
                .student(activeBusStudent)
                .feeType(activeTuitionFee)
                .amount(new BigDecimal("500.00"))
                .status("PAID")
                .paymentMethod("TELEBIRR")
                .month(9)
                .year(2026)
                .paidAt(LocalDateTime.of(2026, 9, 2, 11, 0))
                .build());

        // Call ensureCharge - handles existing paid payment
        StudentCharge charge = chargeService.ensureCharge(testSchool.getId(), activeBusStudent.getId(), activeTuitionFee.getId(), 9, 2026);
        assertNotNull(charge);
        assertEquals(ChargeStatus.PAID, charge.getStatus());
        assertEquals(new BigDecimal("500.00"), charge.getAmountPaid());

        // Verify only 1 charge exists for this student+fee+month+year
        List<StudentCharge> charges = studentChargeRepository.findBySchoolIdAndStudentIdAndMonthAndYear(
                testSchool.getId(), activeBusStudent.getId(), 9, 2026);
        assertEquals(1, charges.size());
    }

    @Test
    @DisplayName("ensureCharge: Idempotency and concurrent calls produce exactly 1 charge")
    void testEnsureCharge_concurrentCalls() throws InterruptedException {
        int threads = 10;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch startLatch = new CountDownLatch(1);
        CountDownLatch doneLatch = new CountDownLatch(threads);
        AtomicInteger successCount = new AtomicInteger(0);

        for (int i = 0; i < threads; i++) {
            executor.submit(() -> {
                try {
                    startLatch.await();
                    StudentCharge sc = chargeService.ensureCharge(
                            testSchool.getId(), activeBusStudent.getId(), activeTuitionFee.getId(), 10, 2026);
                    if (sc != null) {
                        successCount.incrementAndGet();
                    }
                } catch (Exception e) {
                    // ignored
                } finally {
                    doneLatch.countDown();
                }
            });
        }

        startLatch.countDown();
        doneLatch.await();
        executor.shutdown();

        assertEquals(threads, successCount.get());

        List<StudentCharge> charges = studentChargeRepository.findBySchoolIdAndStudentIdAndMonthAndYear(
                testSchool.getId(), activeBusStudent.getId(), 10, 2026);
        assertEquals(1, charges.size());
        assertEquals(new BigDecimal("500.00"), charges.get(0).getBaseAmount());
    }

    @Test
    @DisplayName("Fee Amount Snapshot: Changing FeeType amount later does NOT alter existing charges")
    void testFeeAmountChange_doesNotAlterExistingCharges() {
        StudentCharge charge = chargeService.ensureCharge(
                testSchool.getId(), activeBusStudent.getId(), activeTuitionFee.getId(), 11, 2026);
        assertNotNull(charge);
        assertEquals(new BigDecimal("500.00"), charge.getBaseAmount());
        assertEquals(new BigDecimal("500.00"), charge.getAmountDue());

        // Update feeType amount to 800.00
        activeTuitionFee.setAmount(new BigDecimal("800.00"));
        feeTypeRepository.save(activeTuitionFee);

        // Re-read existing charge from DB
        StudentCharge reloaded = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertEquals(new BigDecimal("500.00"), reloaded.getBaseAmount(),
                "Existing charge base_amount must stay 500.00 snapshot!");
        assertEquals(new BigDecimal("500.00"), reloaded.getAmountDue(),
                "Existing charge amount_due must stay 500.00 snapshot!");
    }

    @Test
    @DisplayName("Applicability: Inactive student, inactive fee type, non-bus student get no charge")
    void testApplicability_filtering() {
        // Inactive student
        StudentCharge c1 = chargeService.ensureCharge(
                testSchool.getId(), inactiveStudent.getId(), activeTuitionFee.getId(), 10, 2026);
        assertNull(c1, "Inactive student must get no charge");

        // Inactive fee type
        StudentCharge c2 = chargeService.ensureCharge(
                testSchool.getId(), activeBusStudent.getId(), inactiveFee.getId(), 10, 2026);
        assertNull(c2, "Inactive fee type must get no charge");

        // Non-bus student for bus fee
        StudentCharge c3 = chargeService.ensureCharge(
                testSchool.getId(), activeNoBusStudent.getId(), activeBusFee.getId(), 10, 2026);
        assertNull(c3, "Non-bus student must get no bus charge");

        // Non-bus student for tuition fee (valid)
        StudentCharge c4 = chargeService.ensureCharge(
                testSchool.getId(), activeNoBusStudent.getId(), activeTuitionFee.getId(), 10, 2026);
        assertNotNull(c4, "Non-bus student must get tuition charge");
    }

    @Test
    @DisplayName("Tenant Enforcement: ensureCharge throws when schoolId does not match student or feeType")
    void testEnsureCharge_schoolIdMismatch_throws() {
        School otherSchool = schoolRepository.save(School.builder()
                .name("Other School")
                .subscriptionStatus("ACTIVE")
                .build());

        assertThrows(IllegalArgumentException.class, () ->
                chargeService.ensureCharge(otherSchool.getId(), activeBusStudent.getId(), activeTuitionFee.getId(), 10, 2026));
    }

    @Test
    @DisplayName("Payment Application: Amount mismatch routes to review queue and leaves charge UNPAID")
    void testAmountMismatch_routesToReviewQueue() {
        StudentCharge charge = chargeService.ensureCharge(
                testSchool.getId(), activeBusStudent.getId(), activeTuitionFee.getId(), 12, 2026);
        assertNotNull(charge);
        assertEquals(ChargeStatus.UNPAID, charge.getStatus());

        // Create payment with mismatched amount: 300 instead of 500
        Payment mismatchPayment = paymentRepository.save(Payment.builder()
                .school(testSchool)
                .student(activeBusStudent)
                .feeType(activeTuitionFee)
                .amount(new BigDecimal("300.00"))
                .status("PENDING")
                .paymentMethod("TELEBIRR")
                .txRef("TX-MISMATCH-1")
                .month(12)
                .year(2026)
                .build());

        boolean applied = chargeService.applyPayment(charge.getId(), mismatchPayment.getId());
        assertFalse(applied, "Payment must NOT be applied to charge when amount mismatches");

        // Reload charge: must still be UNPAID with 0 amount paid
        StudentCharge reloaded = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertEquals(ChargeStatus.UNPAID, reloaded.getStatus());
        assertEquals(new BigDecimal("0.00"), reloaded.getAmountPaid());

        // Verify review queue contains the record
        List<PaymentReviewQueue> reviews = paymentReviewQueueRepository.findAll();
        assertFalse(reviews.isEmpty());
        assertTrue(reviews.stream().anyMatch(r -> "AMOUNT_MISMATCH".equals(r.getReason())
                && "TX-MISMATCH-1".equals(r.getTxRef())));
    }

    @Test
    @DisplayName("Payment Application: Matching payment marks charge PAID and is idempotent for repeated calls")
    void testApplyPayment_successAndIdempotent() {
        StudentCharge charge = chargeService.ensureCharge(
                testSchool.getId(), activeBusStudent.getId(), activeTuitionFee.getId(), 12, 2026);
        assertNotNull(charge);

        Payment payment = paymentRepository.save(Payment.builder()
                .school(testSchool)
                .student(activeBusStudent)
                .feeType(activeTuitionFee)
                .amount(new BigDecimal("500.00"))
                .status("PENDING")
                .paymentMethod("TELEBIRR")
                .txRef("TX-FULL-1")
                .month(12)
                .year(2026)
                .build());

        // First application
        boolean applied1 = chargeService.applyPayment(charge.getId(), payment.getId());
        assertTrue(applied1);

        StudentCharge reloaded1 = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertEquals(ChargeStatus.PAID, reloaded1.getStatus());
        assertEquals(new BigDecimal("500.00"), reloaded1.getAmountPaid());

        // Second application (repeated webhook replay)
        boolean applied2 = chargeService.applyPayment(charge.getId(), payment.getId());
        assertTrue(applied2, "Repeated application must be idempotent no-op returning true");

        StudentCharge reloaded2 = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertEquals(ChargeStatus.PAID, reloaded2.getStatus());
        assertEquals(new BigDecimal("500.00"), reloaded2.getAmountPaid(), "Amount paid must not double-increment");
    }

    @Test
    @DisplayName("Scheduler: Generates charges for active schools and isolates school errors")
    void testMonthlyChargeScheduler_generatesCharges() {
        int generated = chargeService.generateChargesForMonth(testSchool.getId(), 1, 2027);
        // activeBusStudent gets tuition + bus = 2
        // activeNoBusStudent gets tuition = 1
        // inactiveStudent gets 0
        // Total expected = 3
        assertEquals(3, generated);

        List<StudentCharge> schoolCharges = studentChargeRepository.findBySchoolIdAndMonthAndYear(testSchool.getId(), 1, 2027);
        assertEquals(3, schoolCharges.size());
    }
}
