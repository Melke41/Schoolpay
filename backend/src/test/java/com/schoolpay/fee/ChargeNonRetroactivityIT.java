package com.schoolpay.fee;

import com.schoolpay.AbstractPostgresIT;
import com.schoolpay.dto.RecalculateApplyRequest;
import com.schoolpay.dto.RecalculatePreviewResponse;
import com.schoolpay.exception.ConflictException;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.service.ChargeAdminService;
import com.schoolpay.service.ChargeService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Connection;
import java.sql.Statement;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.*;

public class ChargeNonRetroactivityIT extends AbstractPostgresIT {

    @Autowired
    private DataSource dataSource;

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired
    private FeeTypeRepository feeTypeRepository;

    @Autowired
    private StudentChargeRepository studentChargeRepository;

    @Autowired
    private SchoolPaymentSettingsRepository schoolPaymentSettingsRepository;

    @Autowired
    private StudentDiscountRepository studentDiscountRepository;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private ChargeService chargeService;

    @Autowired
    private ChargeAdminService chargeAdminService;

    private Long schoolId;
    private School school;
    private FeeType tuitionFee;

    @BeforeEach
    void setUp() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {
            stmt.execute("TRUNCATE TABLE payments, payment_review_queue, charge_adjustments, student_charges, student_discounts, school_payment_settings, students, fee_types, schools RESTART IDENTITY CASCADE");
        }

        school = schoolRepository.save(School.builder()
                .name("Non-Retro Academy")
                .phone("0911000333")
                .subscriptionStatus("ACTIVE")
                .build());
        schoolId = school.getId();

        // Defaults: Sibling discount OFF
        schoolPaymentSettingsRepository.save(SchoolPaymentSettings.builder()
                .school(school)
                .siblingDiscountEnabled(false)
                .build());

        tuitionFee = feeTypeRepository.save(FeeType.builder()
                .school(school)
                .name("Standard Tuition")
                .amount(new BigDecimal("1000.00"))
                .type("TUITION")
                .academicYear("2025/2026")
                .isActive(true)
                .build());
    }

    @Test
    @DisplayName("Non-retroactivity: Enabling sibling rules does NOT alter existing charges")
    void testEnablingRules_doesNotAlterExistingCharges() {
        String phone = "0911998877";

        Student s1 = studentRepository.save(Student.builder().school(school).fullName("Child 1").grade("G1").parentName("P").parentPhone(phone).isActive(true).build());
        Student s2 = studentRepository.save(Student.builder().school(school).fullName("Child 2").grade("G2").parentName("P").parentPhone(phone).isActive(true).build());

        // Create charges BEFORE enabling sibling discount
        StudentCharge c1 = chargeService.ensureCharge(schoolId, s1.getId(), tuitionFee.getId(), 10, 2026);
        StudentCharge c2 = chargeService.ensureCharge(schoolId, s2.getId(), tuitionFee.getId(), 10, 2026);

        assertEquals(new BigDecimal("1000.00"), c1.getAmountDue());
        assertEquals(new BigDecimal("1000.00"), c2.getAmountDue());

        // Now enable sibling discount 20%
        SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId).orElseThrow();
        settings.setSiblingDiscountEnabled(true);
        settings.setSibling2ndPercent(new BigDecimal("20.00"));
        schoolPaymentSettingsRepository.save(settings);

        // Fetch c2 from DB: it MUST remain untouched (1000.00 due, 0 discount)
        StudentCharge c2Fetched = studentChargeRepository.findById(c2.getId()).orElseThrow();
        assertEquals(new BigDecimal("1000.00"), c2Fetched.getAmountDue());
        assertEquals(new BigDecimal("0.00"), c2Fetched.getDiscountAmount());
    }

    @Test
    @DisplayName("FeeType amount changes NEVER alter existing charges")
    void testFeeTypeAmountChange_neverAltersExistingCharges() {
        Student s = studentRepository.save(Student.builder().school(school).fullName("Student Fee Change").grade("G1").parentName("P").parentPhone("0911000000").isActive(true).build());

        StudentCharge charge = chargeService.ensureCharge(schoolId, s.getId(), tuitionFee.getId(), 10, 2026);
        assertEquals(new BigDecimal("1000.00"), charge.getAmountDue());

        // Admin modifies FeeType amount to 1500.00
        tuitionFee.setAmount(new BigDecimal("1500.00"));
        feeTypeRepository.save(tuitionFee);

        // EnsureCharge for the same period returns the existing snapshot unchanged
        StudentCharge reEnsured = chargeService.ensureCharge(schoolId, s.getId(), tuitionFee.getId(), 10, 2026);
        assertEquals(new BigDecimal("1000.00"), reEnsured.getAmountDue());
        assertEquals(new BigDecimal("1000.00"), reEnsured.getBaseAmount());

        StudentCharge dbCharge = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertEquals(new BigDecimal("1000.00"), dbCharge.getAmountDue());
    }

    @Test
    @DisplayName("PAID charges are NEVER modified during recalculation")
    void testPaidCharges_neverModifiedDuringRecalculate() {
        String phone = "0911998866";
        Student s1 = studentRepository.save(Student.builder().school(school).fullName("Child 1").grade("G1").parentName("P").parentPhone(phone).isActive(true).build());
        Student s2 = studentRepository.save(Student.builder().school(school).fullName("Child 2").grade("G2").parentName("P").parentPhone(phone).isActive(true).build());

        chargeService.ensureCharge(schoolId, s1.getId(), tuitionFee.getId(), 10, 2026);
        StudentCharge c2 = chargeService.ensureCharge(schoolId, s2.getId(), tuitionFee.getId(), 10, 2026);

        // Mark c2 as PAID
        Payment fullPayment = paymentRepository.save(Payment.builder()
                .school(school)
                .student(s2)
                .feeType(tuitionFee)
                .charge(c2)
                .amount(new BigDecimal("1000.00"))
                .status("SUCCESS")
                .month(10)
                .year(2026)
                .paymentMethod("CASH")
                .build());
        chargeService.applyPayment(c2.getId(), fullPayment.getId());

        StudentCharge c2Paid = studentChargeRepository.findById(c2.getId()).orElseThrow();
        assertEquals(ChargeStatus.PAID, c2Paid.getStatus());

        // Enable sibling discount 20%
        SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId).orElseThrow();
        settings.setSiblingDiscountEnabled(true);
        settings.setSibling2ndPercent(new BigDecimal("20.00"));
        schoolPaymentSettingsRepository.save(settings);

        // Preview recalculation for month 10 / year 2026
        RecalculatePreviewResponse preview = chargeAdminService.previewRecalculate(schoolId, 10, 2026);
        // c2 is PAID, so it must NOT be in the diff list!
        assertEquals(0, preview.getAffectedCount());
        assertTrue(preview.getDiffs().isEmpty());
    }

    @Test
    @DisplayName("Recalculate apply returns 409 Conflict if preview values do not match")
    void testRecalculateApply_returns409OnMismatch() {
        String phone = "0911998855";
        Student s1 = studentRepository.save(Student.builder().school(school).fullName("Child 1").grade("G1").parentName("P").parentPhone(phone).isActive(true).build());
        Student s2 = studentRepository.save(Student.builder().school(school).fullName("Child 2").grade("G2").parentName("P").parentPhone(phone).isActive(true).build());

        chargeService.ensureCharge(schoolId, s1.getId(), tuitionFee.getId(), 10, 2026);
        chargeService.ensureCharge(schoolId, s2.getId(), tuitionFee.getId(), 10, 2026);

        // Enable sibling discount
        SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId).orElseThrow();
        settings.setSiblingDiscountEnabled(true);
        settings.setSibling2ndPercent(new BigDecimal("20.00"));
        schoolPaymentSettingsRepository.save(settings);

        RecalculatePreviewResponse preview = chargeAdminService.previewRecalculate(schoolId, 10, 2026);
        assertEquals(1, preview.getAffectedCount());
        assertEquals(new BigDecimal("200.00"), preview.getTotalChange());

        // Send apply request with mismatched affected count (e.g., 99 instead of 1)
        RecalculateApplyRequest badCountReq = RecalculateApplyRequest.builder()
                .month(10)
                .year(2026)
                .expectedAffectedCount(99)
                .expectedTotalChange(new BigDecimal("200.00"))
                .build();

        assertThrows(ConflictException.class, () -> {
            chargeAdminService.applyRecalculate(schoolId, null, badCountReq);
        });

        // Send apply request with mismatched total change
        RecalculateApplyRequest badChangeReq = RecalculateApplyRequest.builder()
                .month(10)
                .year(2026)
                .expectedAffectedCount(1)
                .expectedTotalChange(new BigDecimal("-500.00"))
                .build();

        assertThrows(ConflictException.class, () -> {
            chargeAdminService.applyRecalculate(schoolId, null, badChangeReq);
        });

        // Send apply request with MATCHING preview values -> succeeds
        RecalculateApplyRequest goodReq = RecalculateApplyRequest.builder()
                .month(10)
                .year(2026)
                .expectedAffectedCount(1)
                .expectedTotalChange(new BigDecimal("200.00"))
                .build();

        RecalculatePreviewResponse applied = chargeAdminService.applyRecalculate(schoolId, null, goodReq);
        assertEquals(1, applied.getAffectedCount());
        assertEquals(new BigDecimal("200.00"), applied.getTotalChange());
    }
}
