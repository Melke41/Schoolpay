package com.schoolpay.fee;

import com.schoolpay.AbstractPostgresIT;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.service.ChargeService;
import com.schoolpay.service.SiblingDiscountService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.Statement;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

public class SiblingDiscountsIT extends AbstractPostgresIT {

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
    private ChargeAdjustmentRepository chargeAdjustmentRepository;

    @Autowired
    private StudentDiscountRepository studentDiscountRepository;

    @Autowired
    private SchoolPaymentSettingsRepository schoolPaymentSettingsRepository;

    @Autowired
    private SiblingDiscountService siblingDiscountService;

    @Autowired
    private ChargeService chargeService;

    private Long schoolId;
    private School school;
    private FeeType tuitionFee;
    private FeeType busFee;

    @BeforeEach
    void setUp() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {
            stmt.execute("TRUNCATE TABLE payments, payment_review_queue, charge_adjustments, student_charges, student_discounts, school_payment_settings, students, fee_types, schools RESTART IDENTITY CASCADE");
        }

        school = schoolRepository.save(School.builder()
                .name("Sibling Rule Academy")
                .phone("0911000222")
                .subscriptionStatus("ACTIVE")
                .build());
        schoolId = school.getId();

        schoolPaymentSettingsRepository.save(SchoolPaymentSettings.builder()
                .school(school)
                .siblingDiscountEnabled(true)
                .sibling2ndPercent(new BigDecimal("20.00"))
                .sibling3rdPlusPercent(new BigDecimal("30.00"))
                .allowDiscountStacking(false)
                .build());

        tuitionFee = feeTypeRepository.save(FeeType.builder()
                .school(school)
                .name("Primary Tuition")
                .amount(new BigDecimal("1000.00"))
                .type("TUITION")
                .academicYear("2025/2026")
                .isActive(true)
                .build());

        busFee = feeTypeRepository.save(FeeType.builder()
                .school(school)
                .name("Bus Transportation")
                .amount(new BigDecimal("300.00"))
                .type("BUS")
                .academicYear("2025/2026")
                .isActive(true)
                .build());
    }

    @Test
    @DisplayName("Sibling ordering: 1st pays full, 2nd gets 20%, 3rd gets 30%")
    void testSiblingOrdering_1stFull_2nd20_3rd30() {
        String parentPhone = "0911223344";

        Student child1 = studentRepository.save(Student.builder()
                .school(school)
                .fullName("Child One")
                .grade("Grade 1")
                .parentName("Parent Alpha")
                .parentPhone(parentPhone)
                .isActive(true)
                .build());

        Student child2 = studentRepository.save(Student.builder()
                .school(school)
                .fullName("Child Two")
                .grade("Grade 3")
                .parentName("Parent Alpha")
                .parentPhone(parentPhone)
                .isActive(true)
                .build());

        Student child3 = studentRepository.save(Student.builder()
                .school(school)
                .fullName("Child Three")
                .grade("Grade 5")
                .parentName("Parent Alpha")
                .parentPhone(parentPhone)
                .isActive(true)
                .build());

        StudentCharge charge1 = chargeService.ensureCharge(schoolId, child1.getId(), tuitionFee.getId(), 10, 2026);
        StudentCharge charge2 = chargeService.ensureCharge(schoolId, child2.getId(), tuitionFee.getId(), 10, 2026);
        StudentCharge charge3 = chargeService.ensureCharge(schoolId, child3.getId(), tuitionFee.getId(), 10, 2026);

        // Child 1 (1st): 0 discount -> amount_due = 1000
        assertEquals(new BigDecimal("0.00"), charge1.getDiscountAmount());
        assertEquals(new BigDecimal("1000.00"), charge1.getAmountDue());

        // Child 2 (2nd): 20% discount (200.00) -> amount_due = 800.00
        assertEquals(new BigDecimal("200.00"), charge2.getDiscountAmount());
        assertEquals(new BigDecimal("800.00"), charge2.getAmountDue());

        // Child 3 (3rd): 30% discount (300.00) -> amount_due = 700.00
        assertEquals(new BigDecimal("300.00"), charge3.getDiscountAmount());
        assertEquals(new BigDecimal("700.00"), charge3.getAmountDue());

        // Check adjustments
        List<ChargeAdjustment> adj2 = chargeAdjustmentRepository.findByChargeIdAndSchoolIdOrderByCreatedAtAsc(charge2.getId(), schoolId);
        assertEquals(1, adj2.size());
        assertEquals(AdjustmentSource.SIBLING_RULE, adj2.get(0).getSource());
        assertEquals(new BigDecimal("200.00"), adj2.get(0).getAmount());

        List<ChargeAdjustment> adj3 = chargeAdjustmentRepository.findByChargeIdAndSchoolIdOrderByCreatedAtAsc(charge3.getId(), schoolId);
        assertEquals(1, adj3.size());
        assertEquals(AdjustmentSource.SIBLING_RULE, adj3.get(0).getSource());
        assertEquals(new BigDecimal("300.00"), adj3.get(0).getAmount());
    }

    @Test
    @DisplayName("Deactivated sibling is excluded and does not count towards ordinal")
    void testDeactivatedSibling_notCounted() {
        String parentPhone = "0911223355";

        Student inactiveOldest = studentRepository.save(Student.builder()
                .school(school)
                .fullName("Inactive Oldest")
                .grade("Grade 8")
                .parentName("Parent Beta")
                .parentPhone(parentPhone)
                .isActive(false) // inactive!
                .build());

        Student activeChild1 = studentRepository.save(Student.builder()
                .school(school)
                .fullName("Active Child 1")
                .grade("Grade 2")
                .parentName("Parent Beta")
                .parentPhone(parentPhone)
                .isActive(true)
                .build());

        Student activeChild2 = studentRepository.save(Student.builder()
                .school(school)
                .fullName("Active Child 2")
                .grade("Grade 4")
                .parentName("Parent Beta")
                .parentPhone(parentPhone)
                .isActive(true)
                .build());

        StudentCharge charge1 = chargeService.ensureCharge(schoolId, activeChild1.getId(), tuitionFee.getId(), 10, 2026);
        StudentCharge charge2 = chargeService.ensureCharge(schoolId, activeChild2.getId(), tuitionFee.getId(), 10, 2026);

        // ActiveChild1 is 1st active sibling -> 0% discount
        assertEquals(new BigDecimal("0.00"), charge1.getDiscountAmount());
        assertEquals(new BigDecimal("1000.00"), charge1.getAmountDue());

        // ActiveChild2 is 2nd active sibling -> 20% discount
        assertEquals(new BigDecimal("200.00"), charge2.getDiscountAmount());
        assertEquals(new BigDecimal("800.00"), charge2.getAmountDue());
    }

    @Test
    @DisplayName("Sibling exclusion flag skips student and doesn't count towards ordinal")
    void testSiblingExclusionFlag() {
        String parentPhone = "0911223366";

        Student excludedOldest = studentRepository.save(Student.builder()
                .school(school)
                .fullName("Excluded Oldest")
                .grade("Grade 7")
                .parentName("Parent Gamma")
                .parentPhone(parentPhone)
                .isActive(true)
                .excludeFromSiblingDiscount(true) // Excluded!
                .build());

        Student secondChild = studentRepository.save(Student.builder()
                .school(school)
                .fullName("Second Child")
                .grade("Grade 3")
                .parentName("Parent Gamma")
                .parentPhone(parentPhone)
                .isActive(true)
                .excludeFromSiblingDiscount(false)
                .build());

        Student thirdChild = studentRepository.save(Student.builder()
                .school(school)
                .fullName("Third Child")
                .grade("Grade 1")
                .parentName("Parent Gamma")
                .parentPhone(parentPhone)
                .isActive(true)
                .excludeFromSiblingDiscount(false)
                .build());

        StudentCharge chargeEx = chargeService.ensureCharge(schoolId, excludedOldest.getId(), tuitionFee.getId(), 10, 2026);
        StudentCharge charge2 = chargeService.ensureCharge(schoolId, secondChild.getId(), tuitionFee.getId(), 10, 2026);
        StudentCharge charge3 = chargeService.ensureCharge(schoolId, thirdChild.getId(), tuitionFee.getId(), 10, 2026);

        // Excluded student gets 0% discount
        assertEquals(new BigDecimal("0.00"), chargeEx.getDiscountAmount());

        // Second child is now treated as 1st eligible sibling -> full price (0% discount)
        assertEquals(new BigDecimal("0.00"), charge2.getDiscountAmount());

        // Third child is treated as 2nd eligible sibling -> 20% discount
        assertEquals(new BigDecimal("200.00"), charge3.getDiscountAmount());
    }

    @Test
    @DisplayName("TUITION only: Sibling discount does NOT apply to BUS or non-TUITION fee types")
    void testSiblingDiscount_appliesOnlyToTuition() {
        String parentPhone = "0911223377";

        Student child1 = studentRepository.save(Student.builder()
                .school(school)
                .fullName("Bus Child 1")
                .grade("Grade 1")
                .parentName("Parent Delta")
                .parentPhone(parentPhone)
                .isActive(true)
                .hasBus(true)
                .build());

        Student child2 = studentRepository.save(Student.builder()
                .school(school)
                .fullName("Bus Child 2")
                .grade("Grade 2")
                .parentName("Parent Delta")
                .parentPhone(parentPhone)
                .isActive(true)
                .hasBus(true)
                .build());

        StudentCharge busChargeChild2 = chargeService.ensureCharge(schoolId, child2.getId(), busFee.getId(), 10, 2026);
        assertNotNull(busChargeChild2);

        // Bus fee is NOT TUITION -> 0 discount
        assertEquals(new BigDecimal("0.00"), busChargeChild2.getDiscountAmount());
        assertEquals(new BigDecimal("300.00"), busChargeChild2.getAmountDue());
    }

    @Test
    @DisplayName("Stacking ON vs OFF: Stacking OFF chooses largest; Stacking ON combines discounts")
    void testStackingRules() {
        String parentPhone = "0911223388";

        Student child1 = studentRepository.save(Student.builder()
                .school(school)
                .fullName("Stacking Child 1")
                .grade("Grade 1")
                .parentName("Parent Epsilon")
                .parentPhone(parentPhone)
                .isActive(true)
                .build());

        Student child2 = studentRepository.save(Student.builder()
                .school(school)
                .fullName("Stacking Child 2")
                .grade("Grade 2")
                .parentName("Parent Epsilon")
                .parentPhone(parentPhone)
                .isActive(true)
                .build());

        // Add 15% scholarship student discount to child2
        studentDiscountRepository.save(StudentDiscount.builder()
                .school(school)
                .student(child2)
                .feeType(tuitionFee)
                .discountType(DiscountType.PERCENT)
                .value(new BigDecimal("15.00"))
                .reasonCode(DiscountReason.SCHOLARSHIP)
                .startMonth(10)
                .startYear(2026)
                .active(true)
                .build());

        // Stacking OFF: Sibling 20% vs StudentDiscount 15% -> max is 20% (200.00)
        StudentCharge chargeNonStacked = chargeService.ensureCharge(schoolId, child2.getId(), tuitionFee.getId(), 10, 2026);
        assertEquals(new BigDecimal("200.00"), chargeNonStacked.getDiscountAmount());
        assertEquals(new BigDecimal("800.00"), chargeNonStacked.getAmountDue());

        // Now enable stacking for School
        SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId).orElseThrow();
        settings.setAllowDiscountStacking(true);
        schoolPaymentSettingsRepository.save(settings);

        // Create charge for next month (11/2026) with stacking ON
        StudentCharge chargeStacked = chargeService.ensureCharge(schoolId, child2.getId(), tuitionFee.getId(), 11, 2026);
        // Sibling 20% (200.00) + Scholarship 15% (150.00) = 350.00 total discount
        assertEquals(new BigDecimal("350.00"), chargeStacked.getDiscountAmount());
        assertEquals(new BigDecimal("650.00"), chargeStacked.getAmountDue());
    }

    @Autowired
    private com.schoolpay.service.ChargeAdminService chargeAdminService;

    @Test
    @DisplayName("Ordering modes: OLDEST_FIRST vs YOUNGEST_FIRST vs HIGHEST_GRADE_FIRST")
    void testSiblingOrderingModes() {
        String phone = "0944556677";
        // Seed 3 students with different createdAt and grade
        Student s1 = studentRepository.save(Student.builder()
                .school(school).fullName("Child Grade 8 Older").grade("Grade 8").parentName("P Ord").parentPhone(phone).isActive(true).build());
        s1.setCreatedAt(LocalDateTime.of(2025, 1, 1, 10, 0));
        s1 = studentRepository.save(s1);

        Student s2 = studentRepository.save(Student.builder()
                .school(school).fullName("Child Grade 1 Younger").grade("Grade 1").parentName("P Ord").parentPhone(phone).isActive(true).build());
        s2.setCreatedAt(LocalDateTime.of(2026, 1, 1, 10, 0));
        s2 = studentRepository.save(s2);

        // 1. OLDEST_FIRST (Default): s1 is 1st (0%), s2 is 2nd (20%)
        SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId).orElseThrow();
        settings.setSiblingOrdering("OLDEST_FIRST");
        schoolPaymentSettingsRepository.save(settings);

        assertTrue(siblingDiscountService.evaluateSiblingDiscount(s1, tuitionFee).isEmpty());
        assertTrue(siblingDiscountService.evaluateSiblingDiscount(s2, tuitionFee).isPresent());
        assertEquals(new BigDecimal("20.00"), siblingDiscountService.evaluateSiblingDiscount(s2, tuitionFee).get().getValue());

        // 2. YOUNGEST_FIRST: s2 is 1st (0%), s1 is 2nd (20%)
        settings.setSiblingOrdering("YOUNGEST_FIRST");
        schoolPaymentSettingsRepository.save(settings);

        assertTrue(siblingDiscountService.evaluateSiblingDiscount(s2, tuitionFee).isEmpty());
        assertTrue(siblingDiscountService.evaluateSiblingDiscount(s1, tuitionFee).isPresent());
        assertEquals(new BigDecimal("20.00"), siblingDiscountService.evaluateSiblingDiscount(s1, tuitionFee).get().getValue());

        // 3. HIGHEST_GRADE_FIRST: Grade 8 (s1) is 1st (0%), Grade 1 (s2) is 2nd (20%)
        settings.setSiblingOrdering("HIGHEST_GRADE_FIRST");
        schoolPaymentSettingsRepository.save(settings);

        assertTrue(siblingDiscountService.evaluateSiblingDiscount(s1, tuitionFee).isEmpty());
        assertTrue(siblingDiscountService.evaluateSiblingDiscount(s2, tuitionFee).isPresent());
        assertEquals(new BigDecimal("20.00"), siblingDiscountService.evaluateSiblingDiscount(s2, tuitionFee).get().getValue());
    }

    @Test
    @DisplayName("Category scoping: Sibling discount only applies to configured categories")
    void testSiblingCategoryScoping() {
        String phone = "0988776655";
        Student c1 = studentRepository.save(Student.builder().school(school).fullName("Cat 1").grade("G1").parentName("P").parentPhone(phone).isActive(true).build());
        Student c2 = studentRepository.save(Student.builder().school(school).fullName("Cat 2").grade("G2").parentName("P").parentPhone(phone).isActive(true).build());

        SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId).orElseThrow();
        // Configure only TUITION
        settings.setSiblingFeeCategories("TUITION");
        schoolPaymentSettingsRepository.save(settings);

        assertTrue(siblingDiscountService.evaluateSiblingDiscount(c2, tuitionFee).isPresent());
        assertTrue(siblingDiscountService.evaluateSiblingDiscount(c2, busFee).isEmpty());

        // Configure both TUITION and BUS
        settings.setSiblingFeeCategories("TUITION,BUS");
        schoolPaymentSettingsRepository.save(settings);

        assertTrue(siblingDiscountService.evaluateSiblingDiscount(c2, tuitionFee).isPresent());
        assertTrue(siblingDiscountService.evaluateSiblingDiscount(c2, busFee).isPresent());
    }

    @Test
    @DisplayName("4th+ child tiered percentage: 2nd = 20%, 3rd = 30%, 4th+ = 40%")
    void testFourthPlusChildTieredPercentage() {
        String phone = "0933221100";
        Student c1 = studentRepository.save(Student.builder().school(school).fullName("C1").grade("G1").parentName("P").parentPhone(phone).isActive(true).build());
        Student c2 = studentRepository.save(Student.builder().school(school).fullName("C2").grade("G2").parentName("P").parentPhone(phone).isActive(true).build());
        Student c3 = studentRepository.save(Student.builder().school(school).fullName("C3").grade("G3").parentName("P").parentPhone(phone).isActive(true).build());
        Student c4 = studentRepository.save(Student.builder().school(school).fullName("C4").grade("G4").parentName("P").parentPhone(phone).isActive(true).build());

        SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId).orElseThrow();
        settings.setSibling2ndPercent(new BigDecimal("20.00"));
        settings.setSibling3rdPlusPercent(new BigDecimal("30.00"));
        settings.setSibling4thPlusPercent(new BigDecimal("40.00"));
        schoolPaymentSettingsRepository.save(settings);

        assertTrue(siblingDiscountService.evaluateSiblingDiscount(c1, tuitionFee).isEmpty());
        assertEquals(new BigDecimal("20.00"), siblingDiscountService.evaluateSiblingDiscount(c2, tuitionFee).get().getValue());
        assertEquals(new BigDecimal("30.00"), siblingDiscountService.evaluateSiblingDiscount(c3, tuitionFee).get().getValue());
        assertEquals(new BigDecimal("40.00"), siblingDiscountService.evaluateSiblingDiscount(c4, tuitionFee).get().getValue());
    }

    @Test
    @DisplayName("Staff Child benefit: One-click application applies school default staffChildDefaultPercent")
    void testStaffChildDefaultBenefit() {
        SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId).orElseThrow();
        settings.setStaffChildDefaultPercent(new BigDecimal("50.00"));
        schoolPaymentSettingsRepository.save(settings);

        Student staffStudent = studentRepository.save(Student.builder()
                .school(school).fullName("Teacher Child").grade("G4").parentName("Staff Member").parentPhone("0911559922").isActive(true).build());

        com.schoolpay.dto.StudentDiscountRequest req = new com.schoolpay.dto.StudentDiscountRequest();
        req.setReasonCode(DiscountReason.STAFF_CHILD);
        req.setDiscountType(DiscountType.PERCENT);
        req.setValue(null); // Leave blank to trigger default
        req.setStartMonth(10);
        req.setStartYear(2026);

        com.schoolpay.dto.StudentDiscountResponse res = chargeAdminService.addStudentDiscount(schoolId, staffStudent.getId(), null, req);
        assertNotNull(res);
        assertEquals(new BigDecimal("50.00"), res.getValue());
        assertEquals(DiscountReason.STAFF_CHILD, res.getReasonCode());
    }

    @Test
    @DisplayName("Scope Control Step 6C: Late fee settings have NO effect on generated charges")
    void testLateFeeSettingsHaveNoEffectYet() {
        Student testStudent = studentRepository.save(Student.builder()
                .school(school).fullName("Late Fee Check Student").grade("G6").parentName("Parent Check").parentPhone("0977889900").isActive(true).build());

        // Ensure charge generated for this period
        StudentCharge charge = chargeService.ensureCharge(schoolId, testStudent.getId(), tuitionFee.getId(), 10, 2026);
        assertNotNull(charge);
        assertEquals(new BigDecimal("1000.00"), charge.getBaseAmount());
        assertEquals(new BigDecimal("0.00"), charge.getLateFeeAmount());
        assertEquals(new BigDecimal("1000.00"), charge.getAmountDue());
    }
}
