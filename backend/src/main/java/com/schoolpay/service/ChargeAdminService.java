package com.schoolpay.service;

import com.schoolpay.dto.*;
import com.schoolpay.exception.ConflictException;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.fee.DiscountCalculationResult;
import com.schoolpay.fee.DiscountCalculator;
import com.schoolpay.fee.DiscountCandidate;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.util.InputSanitizer;
import com.schoolpay.util.PhoneNormalizer;
import com.schoolpay.util.SecurityUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class ChargeAdminService {

    private final SchoolPaymentSettingsRepository schoolPaymentSettingsRepository;
    private final StudentDiscountRepository studentDiscountRepository;
    private final ChargeAdjustmentRepository chargeAdjustmentRepository;
    private final StudentChargeRepository studentChargeRepository;
    private final StudentRepository studentRepository;
    private final FeeTypeRepository feeTypeRepository;
    private final AdminRepository adminRepository;
    private final SchoolRepository schoolRepository;
    private final SiblingDiscountService siblingDiscountService;
    private final SecurityUtil securityUtil;
    private final InputSanitizer inputSanitizer;
    private final AuditLogService auditLogService;
    private final ObjectProvider<DashboardService> dashboardServiceProvider;

    @Transactional(readOnly = true)
    public PaymentSettingsDto getPaymentSettings(Long schoolId) {
        SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId)
                .orElse(null);

        if (settings == null) {
            return PaymentSettingsDto.builder()
                    .allowPartialPayments(false)
                    .minPartialAmount(null)
                    .siblingDiscountEnabled(false)
                    .sibling2ndPercent(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP))
                    .sibling3rdPlusPercent(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP))
                    .allowDiscountStacking(false)
                    .dueDatesEnabled(false)
                    .gracePeriodDays(0)
                    .lateFeeEnabled(false)
                    .earlyDiscountEnabled(false)
                    .preDueReminderDays(0)
                    .build();
        }

        return toSettingsDto(settings);
    }

    @Transactional
    public PaymentSettingsDto updatePaymentSettings(Long schoolId, Long adminId, PaymentSettingsDto dto) {
        if (securityUtil != null) {
            securityUtil.checkSchoolSubscription(schoolId);
        }

        SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId)
                .orElseGet(() -> {
                    School school = schoolRepository.findById(schoolId)
                            .orElseThrow(() -> new ResourceNotFoundException("School not found: " + schoolId));
                    return SchoolPaymentSettings.builder()
                            .school(school)
                            .allowPartialPayments(false)
                            .siblingDiscountEnabled(false)
                            .allowDiscountStacking(false)
                            .dueDatesEnabled(false)
                            .gracePeriodDays(0)
                            .lateFeeEnabled(false)
                            .earlyDiscountEnabled(false)
                            .reminderDaysBeforeDue(0)
                            .build();
                });

        Map<String, Object> beforeState = new LinkedHashMap<>();
        beforeState.put("allowPartialPayments", settings.getAllowPartialPayments());
        beforeState.put("minPartialAmount", settings.getMinPartialAmount());
        beforeState.put("siblingDiscountEnabled", settings.getSiblingDiscountEnabled());
        beforeState.put("sibling2ndPercent", settings.getSibling2ndPercent());
        beforeState.put("sibling3rdPlusPercent", settings.getSibling3rdPlusPercent());
        beforeState.put("sibling4thPlusPercent", settings.getSibling4thPlusPercent());
        beforeState.put("siblingFeeCategories", settings.getSiblingFeeCategories());
        beforeState.put("siblingOrdering", settings.getSiblingOrdering());
        beforeState.put("staffChildDefaultPercent", settings.getStaffChildDefaultPercent());
        beforeState.put("allowDiscountStacking", settings.getAllowDiscountStacking());
        beforeState.put("dueDatesEnabled", settings.getDueDatesEnabled());
        beforeState.put("dueDayOfMonth", settings.getDueDayOfMonth());
        beforeState.put("gracePeriodDays", settings.getGracePeriodDays());
        beforeState.put("lateFeeEnabled", settings.getLateFeeEnabled());
        beforeState.put("lateFeeType", settings.getLateFeeType());
        beforeState.put("lateFeeFlatAmount", settings.getLateFeeFlatAmount());
        beforeState.put("lateFeePercent", settings.getLateFeePercent());
        beforeState.put("lateFeeMaxAmount", settings.getLateFeeMaxAmount());
        beforeState.put("lateFeeCategories", settings.getLateFeeCategories());
        beforeState.put("earlyDiscountEnabled", settings.getEarlyDiscountEnabled());
        beforeState.put("earlyDiscountPercent", settings.getEarlyDiscountPercent());
        beforeState.put("earlyDiscountDaysBeforeDue", settings.getEarlyDiscountDaysBeforeDue());
        beforeState.put("reminderDaysBeforeDue", settings.getReminderDaysBeforeDue());

        settings.setAllowPartialPayments(Boolean.TRUE.equals(dto.getAllowPartialPayments()));
        settings.setMinPartialAmount(dto.getMinPartialAmount() != null
                ? dto.getMinPartialAmount().setScale(2, RoundingMode.HALF_UP) : null);
        settings.setSiblingDiscountEnabled(Boolean.TRUE.equals(dto.getSiblingDiscountEnabled()));
        settings.setSibling2ndPercent(dto.getSibling2ndPercent() != null
                ? dto.getSibling2ndPercent().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        settings.setSibling3rdPlusPercent(dto.getSibling3rdPlusPercent() != null
                ? dto.getSibling3rdPlusPercent().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        settings.setSibling4thPlusPercent(dto.getSibling4thPlusPercent() != null
                ? dto.getSibling4thPlusPercent().setScale(2, RoundingMode.HALF_UP) : null);
        settings.setSiblingFeeCategories(dto.getSiblingFeeCategories() != null && !dto.getSiblingFeeCategories().isBlank()
                ? dto.getSiblingFeeCategories().trim() : "TUITION");
        settings.setSiblingOrdering(dto.getSiblingOrdering() != null && !dto.getSiblingOrdering().isBlank()
                ? dto.getSiblingOrdering().trim().toUpperCase() : "OLDEST_FIRST");
        settings.setStaffChildDefaultPercent(dto.getStaffChildDefaultPercent() != null
                ? dto.getStaffChildDefaultPercent().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        settings.setAllowDiscountStacking(Boolean.TRUE.equals(dto.getAllowDiscountStacking()));

        // Step 6C settings
        settings.setDueDatesEnabled(Boolean.TRUE.equals(dto.getDueDatesEnabled()));
        if (Boolean.TRUE.equals(dto.getDueDatesEnabled())) {
            if (dto.getDefaultDueDay() == null || dto.getDefaultDueDay() < 1 || dto.getDefaultDueDay() > 28) {
                throw new IllegalArgumentException("Default due day of month must be between 1 and 28");
            }
        }
        settings.setDueDayOfMonth(dto.getDefaultDueDay());
        settings.setGracePeriodDays(dto.getGracePeriodDays() != null ? dto.getGracePeriodDays() : 0);

        settings.setLateFeeEnabled(Boolean.TRUE.equals(dto.getLateFeeEnabled()));
        if (dto.getLateFeeType() != null && !dto.getLateFeeType().isBlank()) {
            settings.setLateFeeType(LateFeeType.valueOf(dto.getLateFeeType().trim().toUpperCase()));
        } else {
            settings.setLateFeeType(LateFeeType.FLAT);
        }
        settings.setLateFeeFlatAmount(dto.getLateFeeAmount() != null
                ? dto.getLateFeeAmount().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        settings.setLateFeePercent(dto.getLateFeePercent() != null
                ? dto.getLateFeePercent().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        settings.setLateFeeMaxAmount(dto.getLateFeeMaxAmount() != null
                ? dto.getLateFeeMaxAmount().setScale(2, RoundingMode.HALF_UP) : null);
        settings.setLateFeeCategories(dto.getLateFeeCategories() != null && !dto.getLateFeeCategories().isBlank()
                ? dto.getLateFeeCategories().trim() : "TUITION");

        settings.setEarlyDiscountEnabled(Boolean.TRUE.equals(dto.getEarlyDiscountEnabled()));
        settings.setEarlyDiscountPercent(dto.getEarlyDiscountPercent() != null
                ? dto.getEarlyDiscountPercent().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        settings.setEarlyDiscountDaysBeforeDue(dto.getEarlyDiscountDaysBeforeDue() != null ? dto.getEarlyDiscountDaysBeforeDue() : 0);
        settings.setReminderDaysBeforeDue(dto.getPreDueReminderDays() != null ? dto.getPreDueReminderDays() : 0);

        SchoolPaymentSettings saved = schoolPaymentSettingsRepository.save(settings);

        Map<String, Object> afterState = new LinkedHashMap<>();
        afterState.put("allowPartialPayments", saved.getAllowPartialPayments());
        afterState.put("minPartialAmount", saved.getMinPartialAmount());
        afterState.put("siblingDiscountEnabled", saved.getSiblingDiscountEnabled());
        afterState.put("sibling2ndPercent", saved.getSibling2ndPercent());
        afterState.put("sibling3rdPlusPercent", saved.getSibling3rdPlusPercent());
        afterState.put("sibling4thPlusPercent", saved.getSibling4thPlusPercent());
        afterState.put("siblingFeeCategories", saved.getSiblingFeeCategories());
        afterState.put("siblingOrdering", saved.getSiblingOrdering());
        afterState.put("staffChildDefaultPercent", saved.getStaffChildDefaultPercent());
        afterState.put("allowDiscountStacking", saved.getAllowDiscountStacking());
        afterState.put("dueDatesEnabled", saved.getDueDatesEnabled());
        afterState.put("dueDayOfMonth", saved.getDueDayOfMonth());
        afterState.put("gracePeriodDays", saved.getGracePeriodDays());
        afterState.put("lateFeeEnabled", saved.getLateFeeEnabled());
        afterState.put("lateFeeType", saved.getLateFeeType());
        afterState.put("lateFeeFlatAmount", saved.getLateFeeFlatAmount());
        afterState.put("lateFeePercent", saved.getLateFeePercent());
        afterState.put("lateFeeMaxAmount", saved.getLateFeeMaxAmount());
        afterState.put("lateFeeCategories", saved.getLateFeeCategories());
        afterState.put("earlyDiscountEnabled", saved.getEarlyDiscountEnabled());
        afterState.put("earlyDiscountPercent", saved.getEarlyDiscountPercent());
        afterState.put("earlyDiscountDaysBeforeDue", saved.getEarlyDiscountDaysBeforeDue());
        afterState.put("reminderDaysBeforeDue", saved.getReminderDaysBeforeDue());

        if (auditLogService != null) {
            String adminPhone = null;
            if (adminId != null) {
                adminPhone = adminRepository.findById(adminId).map(Admin::getPhone).orElse(null);
            }
            auditLogService.log(
                    adminPhone, "SCHOOL_ADMIN", adminId, schoolId,
                    "UPDATE_PAYMENT_SETTINGS", "SCHOOL_PAYMENT_SETTINGS", saved.getId(),
                    beforeState, afterState, null, "Updated payment settings", true, null
            );
        }

        return toSettingsDto(saved);
    }

    @Transactional(readOnly = true)
    public List<StudentDiscountResponse> getStudentDiscounts(Long schoolId, Long studentId) {
        studentRepository.findByIdAndSchoolId(studentId, schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found: " + studentId));

        return studentDiscountRepository.findByStudentIdAndSchoolId(studentId, schoolId).stream()
                .map(this::toDiscountResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public StudentDiscountResponse addStudentDiscount(Long schoolId, Long studentId, Long adminId, StudentDiscountRequest req) {
        if (securityUtil != null) {
            securityUtil.checkSchoolSubscription(schoolId);
        }

        Student student = studentRepository.findByIdAndSchoolId(studentId, schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found: " + studentId));

        FeeType feeType = null;
        if (req.getFeeTypeId() != null) {
            feeType = feeTypeRepository.findByIdAndSchoolId(req.getFeeTypeId(), schoolId)
                    .orElseThrow(() -> new ResourceNotFoundException("Fee type not found: " + req.getFeeTypeId()));
        }

        String note = req.getNote();
        if (note != null && inputSanitizer != null) {
            note = inputSanitizer.sanitizeText(note);
            if (note.length() > 200) {
                note = note.substring(0, 200);
            }
        }

        Admin admin = (adminId != null) ? adminRepository.findById(adminId).orElse(null) : null;

        BigDecimal discountValue = req.getValue();
        if (com.schoolpay.model.DiscountReason.STAFF_CHILD.equals(req.getReasonCode()) && (discountValue == null || discountValue.compareTo(BigDecimal.ZERO) <= 0)) {
            SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId).orElse(null);
            if (settings != null && settings.getStaffChildDefaultPercent() != null && settings.getStaffChildDefaultPercent().compareTo(BigDecimal.ZERO) > 0) {
                discountValue = settings.getStaffChildDefaultPercent();
            }
        }
        if (discountValue == null) {
            discountValue = BigDecimal.ZERO;
        }

        StudentDiscount discount = StudentDiscount.builder()
                .school(student.getSchool())
                .student(student)
                .feeType(feeType)
                .discountType(req.getDiscountType() != null ? req.getDiscountType() : com.schoolpay.model.DiscountType.PERCENT)
                .value(discountValue.setScale(2, RoundingMode.HALF_UP))
                .reasonCode(req.getReasonCode())
                .note(note)
                .startMonth(req.getStartMonth())
                .startYear(req.getStartYear())
                .endMonth(req.getEndMonth())
                .endYear(req.getEndYear())
                .active(true)
                .createdByAdmin(admin)
                .createdAt(LocalDateTime.now())
                .build();

        StudentDiscount saved = studentDiscountRepository.save(discount);

        if (auditLogService != null) {
            String adminPhone = admin != null ? admin.getPhone() : null;
            Map<String, Object> afterState = new LinkedHashMap<>();
            afterState.put("studentId", studentId);
            afterState.put("feeTypeId", req.getFeeTypeId());
            afterState.put("discountType", req.getDiscountType());
            afterState.put("value", req.getValue());
            auditLogService.log(
                    adminPhone, "SCHOOL_ADMIN", adminId, schoolId,
                    "ADD_STUDENT_DISCOUNT", "STUDENT_DISCOUNT", saved.getId(),
                    null, afterState, null, "Added student discount", true, null
            );
        }

        return toDiscountResponse(saved);
    }

    @Transactional
    public StudentDiscountResponse endStudentDiscount(Long schoolId, Long studentId, Long discountId, Long adminId) {
        if (securityUtil != null) {
            securityUtil.checkSchoolSubscription(schoolId);
        }

        studentRepository.findByIdAndSchoolId(studentId, schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found: " + studentId));

        StudentDiscount discount = studentDiscountRepository.findByIdAndSchoolId(discountId, schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("Student discount not found: " + discountId));

        if (Boolean.TRUE.equals(discount.getActive())) {
            discount.setActive(false);
            discount.setEndedAt(LocalDateTime.now());
            discount = studentDiscountRepository.save(discount);

            if (auditLogService != null) {
                String adminPhone = (adminId != null) ? adminRepository.findById(adminId).map(Admin::getPhone).orElse(null) : null;
                auditLogService.log(
                        adminPhone, "SCHOOL_ADMIN", adminId, schoolId,
                        "END_STUDENT_DISCOUNT", "STUDENT_DISCOUNT", discount.getId(),
                        Map.of("active", true), Map.of("active", false), null, "Ended student discount", true, null
                );
            }
        }

        return toDiscountResponse(discount);
    }

    @Transactional
    public void updateSiblingExclusion(Long schoolId, Long studentId, Long adminId, boolean exclude) {
        if (securityUtil != null) {
            securityUtil.checkSchoolSubscription(schoolId);
        }

        Student student = studentRepository.findByIdAndSchoolId(studentId, schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found: " + studentId));

        boolean before = Boolean.TRUE.equals(student.getExcludeFromSiblingDiscount());
        student.setExcludeFromSiblingDiscount(exclude);
        studentRepository.save(student);

        if (auditLogService != null) {
            String adminPhone = (adminId != null) ? adminRepository.findById(adminId).map(Admin::getPhone).orElse(null) : null;
            auditLogService.log(
                    adminPhone, "SCHOOL_ADMIN", adminId, schoolId,
                    "UPDATE_SIBLING_EXCLUSION", "STUDENT", student.getId(),
                    Map.of("excludeFromSiblingDiscount", before),
                    Map.of("excludeFromSiblingDiscount", exclude),
                    null, "Updated sibling exclusion flag", true, null
            );
        }
    }

    @Transactional
    public StudentCharge applyManualAdjustment(Long schoolId, Long chargeId, Long adminId, ManualAdjustmentRequest req) {
        if (securityUtil != null) {
            securityUtil.checkSchoolSubscription(schoolId);
        }

        StudentCharge charge = studentChargeRepository.findByIdAndSchoolIdWithLock(chargeId, schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("Charge not found: " + chargeId));

        if (ChargeStatus.PAID.equals(charge.getStatus()) || ChargeStatus.WAIVED.equals(charge.getStatus()) || ChargeStatus.CANCELLED.equals(charge.getStatus())) {
            throw new IllegalStateException("Cannot adjust finalized charge with status: " + charge.getStatus());
        }

        BigDecimal outstanding = charge.getAmountDue().subtract(charge.getAmountPaid());
        BigDecimal adjAmount = req.getAmount().setScale(2, RoundingMode.HALF_UP);

        if (adjAmount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Adjustment amount must be positive");
        }
        if (adjAmount.compareTo(outstanding) > 0) {
            throw new IllegalArgumentException("Adjustment amount ETB " + adjAmount + " exceeds outstanding balance of ETB " + outstanding);
        }

        String note = req.getNote();
        if (note != null && inputSanitizer != null) {
            note = inputSanitizer.sanitizeText(note);
            if (note.length() > 200) {
                note = note.substring(0, 200);
            }
        }

        Admin admin = (adminId != null) ? adminRepository.findById(adminId).orElse(null) : null;

        ChargeAdjustment adjustment = ChargeAdjustment.builder()
                .school(charge.getSchool())
                .charge(charge)
                .type(AdjustmentType.DISCOUNT)
                .amount(adjAmount)
                .source(AdjustmentSource.ADMIN_MANUAL)
                .reasonCode(req.getReasonCode() != null ? req.getReasonCode() : "ADMIN_MANUAL")
                .note(note)
                .actorAdmin(admin)
                .createdAt(LocalDateTime.now())
                .build();

        chargeAdjustmentRepository.save(adjustment);

        // Update charge money fields
        BigDecimal newDiscount = charge.getDiscountAmount().add(adjAmount).setScale(2, RoundingMode.HALF_UP);
        BigDecimal newDue = charge.getBaseAmount().subtract(newDiscount).add(charge.getLateFeeAmount()).setScale(2, RoundingMode.HALF_UP);
        charge.setDiscountAmount(newDiscount);
        charge.setAmountDue(newDue);

        BigDecimal newOutstanding = newDue.subtract(charge.getAmountPaid());
        if (newOutstanding.compareTo(BigDecimal.ZERO) == 0) {
            if (charge.getAmountPaid().compareTo(BigDecimal.ZERO) == 0) {
                charge.setStatus(ChargeStatus.WAIVED);
            } else {
                charge.setStatus(ChargeStatus.PAID);
            }
        } else if (charge.getAmountPaid().compareTo(BigDecimal.ZERO) > 0) {
            charge.setStatus(ChargeStatus.PARTIAL);
        } else {
            charge.setStatus(ChargeStatus.UNPAID);
        }

        StudentCharge saved = studentChargeRepository.save(charge);

        DashboardService dashboardService = dashboardServiceProvider.getIfAvailable();
        if (dashboardService != null) {
            dashboardService.evictDashboardCache(schoolId);
        }

        if (auditLogService != null) {
            String adminPhone = admin != null ? admin.getPhone() : null;
            Map<String, Object> afterState = new LinkedHashMap<>();
            afterState.put("chargeId", chargeId);
            afterState.put("amount", adjAmount);
            afterState.put("newDue", newDue);
            afterState.put("newStatus", charge.getStatus());
            auditLogService.log(
                    adminPhone, "SCHOOL_ADMIN", adminId, schoolId,
                    "MANUAL_DISCOUNT_ADJUSTMENT", "STUDENT_CHARGE", chargeId,
                    Map.of("oldDue", charge.getAmountDue()), afterState, null,
                    "Applied manual discount adjustment", true, null
            );
        }

        return saved;
    }

    @Transactional(readOnly = true)
    public RecalculatePreviewResponse previewRecalculate(Long schoolId, Integer month, Integer year) {
        SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId).orElse(null);
        boolean allowStacking = settings != null && Boolean.TRUE.equals(settings.getAllowDiscountStacking());

        // 1. Build family groups
        Map<String, List<Student>> familyGroupsMap = siblingDiscountService.getFamilyGroups(schoolId);
        List<FamilyGroupDto> familyGroups = new ArrayList<>();

        for (Map.Entry<String, List<Student>> entry : familyGroupsMap.entrySet()) {
            List<Student> siblings = entry.getValue();
            if (siblings.isEmpty()) continue;
            String parentName = siblings.get(0).getParentName();

            List<FamilyGroupDto.FamilyStudentItem> studentItems = new ArrayList<>();
            for (int i = 0; i < siblings.size(); i++) {
                Student s = siblings.get(i);
                boolean excluded = Boolean.TRUE.equals(s.getExcludeFromSiblingDiscount());
                BigDecimal discountPct = BigDecimal.ZERO;
                if (!excluded && settings != null && Boolean.TRUE.equals(settings.getSiblingDiscountEnabled())) {
                    if (i == 1) {
                        discountPct = settings.getSibling2ndPercent();
                    } else if (i == 2) {
                        discountPct = settings.getSibling3rdPlusPercent();
                    } else if (i >= 3) {
                        discountPct = settings.getSibling4thPlusPercent() != null
                                ? settings.getSibling4thPlusPercent()
                                : settings.getSibling3rdPlusPercent();
                    }
                }

                studentItems.add(FamilyGroupDto.FamilyStudentItem.builder()
                        .studentId(s.getId())
                        .fullName(s.getFullName())
                        .grade(s.getGrade())
                        .siblingOrder(i + 1)
                        .siblingDiscountPercent(discountPct)
                        .excludedFromSiblingDiscount(excluded)
                        .build());
            }

            familyGroups.add(FamilyGroupDto.builder()
                    .parentPhone(entry.getKey())
                    .parentName(parentName)
                    .students(studentItems)
                    .build());
        }

        // 2. Evaluate diffs for UNPAID and PARTIAL charges in the given month/year
        List<StudentCharge> monthCharges = studentChargeRepository.findBySchoolIdAndMonthAndYear(schoolId, month, year);
        List<ChargeDiffDto> diffs = new ArrayList<>();
        BigDecimal totalChange = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        int affectedCount = 0;

        for (StudentCharge charge : monthCharges) {
            // PAID, WAIVED, CANCELLED charges are never modified!
            if (!ChargeStatus.UNPAID.equals(charge.getStatus()) && !ChargeStatus.PARTIAL.equals(charge.getStatus())) {
                continue;
            }

            List<DiscountCandidate> candidates = new ArrayList<>();

            // A. Active student discounts
            List<StudentDiscount> activeDiscounts = studentDiscountRepository
                    .findByStudentIdAndSchoolIdAndActiveTrue(charge.getStudent().getId(), schoolId);
            for (StudentDiscount sd : activeDiscounts) {
                boolean periodMatches = (sd.getStartYear() < year || (sd.getStartYear().equals(year) && sd.getStartMonth() <= month))
                        && (sd.getEndYear() == null || (sd.getEndYear() > year || (sd.getEndYear().equals(year) && sd.getEndMonth() >= month)));
                if (!periodMatches) continue;

                boolean feeTypeMatches = (sd.getFeeType() != null && sd.getFeeType().getId().equals(charge.getFeeType().getId()))
                        || (sd.getFeeType() == null && "TUITION".equalsIgnoreCase(charge.getFeeType().getType()));
                if (!feeTypeMatches) continue;

                candidates.add(DiscountCandidate.builder()
                        .source(AdjustmentSource.STUDENT_DISCOUNT)
                        .discountType(sd.getDiscountType())
                        .value(sd.getValue())
                        .reasonCode(sd.getReasonCode().name())
                        .note(sd.getNote())
                        .studentDiscountId(sd.getId())
                        .build());
            }

            // B. Sibling discount
            Optional<DiscountCandidate> siblingCandidate = siblingDiscountService
                    .evaluateSiblingDiscount(charge.getStudent(), charge.getFeeType());
            siblingCandidate.ifPresent(candidates::add);

            // C. Existing ADMIN_MANUAL adjustments on this charge (preserved)
            List<ChargeAdjustment> existingAdjustments = chargeAdjustmentRepository.findByChargeId(charge.getId());
            for (ChargeAdjustment adj : existingAdjustments) {
                if (AdjustmentSource.ADMIN_MANUAL.equals(adj.getSource()) && AdjustmentType.DISCOUNT.equals(adj.getType())) {
                    candidates.add(DiscountCandidate.builder()
                            .source(AdjustmentSource.ADMIN_MANUAL)
                            .discountType(DiscountType.FIXED)
                            .value(adj.getAmount())
                            .reasonCode(adj.getReasonCode())
                            .note(adj.getNote())
                            .build());
                }
            }

            DiscountCalculationResult calc = DiscountCalculator.calculate(charge.getBaseAmount(), candidates, allowStacking);
            BigDecimal newDiscount = calc.getDiscountTotal();
            BigDecimal newDue = calc.getAmountDue().add(charge.getLateFeeAmount()).setScale(2, RoundingMode.HALF_UP);

            if (newDiscount.compareTo(charge.getDiscountAmount()) != 0) {
                BigDecimal delta = charge.getAmountDue().subtract(newDue).setScale(2, RoundingMode.HALF_UP);
                String newStatus;
                BigDecimal outstanding = newDue.subtract(charge.getAmountPaid());
                if (outstanding.compareTo(BigDecimal.ZERO) <= 0) {
                    newStatus = (charge.getAmountPaid().compareTo(BigDecimal.ZERO) == 0) ? "WAIVED" : "PAID";
                } else if (charge.getAmountPaid().compareTo(BigDecimal.ZERO) > 0) {
                    newStatus = "PARTIAL";
                } else {
                    newStatus = "UNPAID";
                }

                diffs.add(ChargeDiffDto.builder()
                        .chargeId(charge.getId())
                        .studentId(charge.getStudent().getId())
                        .studentName(charge.getStudent().getFullName())
                        .feeTypeName(charge.getFeeType().getName())
                        .currentDiscount(charge.getDiscountAmount())
                        .currentDue(charge.getAmountDue())
                        .newDiscount(newDiscount)
                        .newDue(newDue)
                        .delta(delta)
                        .currentStatus(charge.getStatus().name())
                        .newStatus(newStatus)
                        .build());

                affectedCount++;
                totalChange = totalChange.add(delta);
            }
        }

        return RecalculatePreviewResponse.builder()
                .month(month)
                .year(year)
                .affectedCount(affectedCount)
                .totalChange(totalChange)
                .familyGroups(familyGroups)
                .diffs(diffs)
                .build();
    }

    @Transactional
    public RecalculatePreviewResponse applyRecalculate(Long schoolId, Long adminId, RecalculateApplyRequest req) {
        if (securityUtil != null) {
            securityUtil.checkSchoolSubscription(schoolId);
        }

        RecalculatePreviewResponse preview = previewRecalculate(schoolId, req.getMonth(), req.getYear());

        if (preview.getAffectedCount() != req.getExpectedAffectedCount()
                || preview.getTotalChange().compareTo(req.getExpectedTotalChange()) != 0) {
            throw new ConflictException(String.format(Locale.US,
                    "Recalculation conflict: preview affected %d charges with total delta ETB %.2f, but request expected %d charges with delta ETB %.2f",
                    preview.getAffectedCount(), preview.getTotalChange(), req.getExpectedAffectedCount(), req.getExpectedTotalChange()));
        }

        Admin admin = (adminId != null) ? adminRepository.findById(adminId).orElse(null) : null;

        for (ChargeDiffDto diff : preview.getDiffs()) {
            StudentCharge charge = studentChargeRepository.findByIdAndSchoolIdWithLock(diff.getChargeId(), schoolId)
                    .orElseThrow(() -> new ResourceNotFoundException("Charge not found: " + diff.getChargeId()));

            BigDecimal discountDiff = diff.getNewDiscount().subtract(charge.getDiscountAmount()).setScale(2, RoundingMode.HALF_UP);
            if (discountDiff.compareTo(BigDecimal.ZERO) > 0) {
                ChargeAdjustment adjustment = ChargeAdjustment.builder()
                        .school(charge.getSchool())
                        .charge(charge)
                        .type(AdjustmentType.DISCOUNT)
                        .amount(discountDiff)
                        .source(AdjustmentSource.SYSTEM)
                        .reasonCode("RECALCULATION")
                        .note("Rule recalculation adjustment")
                        .actorAdmin(admin)
                        .createdAt(LocalDateTime.now())
                        .build();
                chargeAdjustmentRepository.save(adjustment);
            }

            charge.setDiscountAmount(diff.getNewDiscount());
            charge.setAmountDue(diff.getNewDue());
            charge.setStatus(ChargeStatus.valueOf(diff.getNewStatus()));
            studentChargeRepository.save(charge);
        }

        DashboardService dashboardService = dashboardServiceProvider.getIfAvailable();
        if (dashboardService != null) {
            dashboardService.evictDashboardCache(schoolId);
        }

        if (auditLogService != null) {
            String adminPhone = admin != null ? admin.getPhone() : null;
            auditLogService.log(
                    adminPhone, "SCHOOL_ADMIN", adminId, schoolId,
                    "RECALCULATE_CHARGES", "STUDENT_CHARGE", null,
                    null, Map.of("affectedCount", preview.getAffectedCount(), "totalChange", preview.getTotalChange()),
                    null, "Applied charge recalculation", true, null
            );
        }

        return preview;
    }

    private PaymentSettingsDto toSettingsDto(SchoolPaymentSettings s) {
        return PaymentSettingsDto.builder()
                .allowPartialPayments(s.getAllowPartialPayments())
                .minPartialAmount(s.getMinPartialAmount())
                .siblingDiscountEnabled(s.getSiblingDiscountEnabled())
                .sibling2ndPercent(s.getSibling2ndPercent())
                .sibling3rdPlusPercent(s.getSibling3rdPlusPercent())
                .sibling4thPlusPercent(s.getSibling4thPlusPercent())
                .siblingFeeCategories(s.getSiblingFeeCategories())
                .siblingOrdering(s.getSiblingOrdering())
                .staffChildDefaultPercent(s.getStaffChildDefaultPercent())
                .allowDiscountStacking(s.getAllowDiscountStacking())
                .dueDatesEnabled(s.getDueDatesEnabled())
                .defaultDueDay(s.getDueDayOfMonth())
                .gracePeriodDays(s.getGracePeriodDays())
                .lateFeeEnabled(s.getLateFeeEnabled())
                .lateFeeType(s.getLateFeeType() != null ? s.getLateFeeType().name() : null)
                .lateFeeAmount(s.getLateFeeFlatAmount())
                .lateFeePercent(s.getLateFeePercent())
                .lateFeeMaxAmount(s.getLateFeeMaxAmount())
                .lateFeeCategories(s.getLateFeeCategories())
                .earlyDiscountEnabled(s.getEarlyDiscountEnabled())
                .earlyDiscountPercent(s.getEarlyDiscountPercent())
                .earlyDiscountDaysBeforeDue(s.getEarlyDiscountDaysBeforeDue())
                .preDueReminderDays(s.getReminderDaysBeforeDue())
                .build();
    }

    private StudentDiscountResponse toDiscountResponse(StudentDiscount d) {
        return StudentDiscountResponse.builder()
                .id(d.getId())
                .studentId(d.getStudent().getId())
                .feeTypeId(d.getFeeType() != null ? d.getFeeType().getId() : null)
                .feeTypeName(d.getFeeType() != null ? d.getFeeType().getName() : "All Tuition")
                .discountType(d.getDiscountType())
                .value(d.getValue())
                .reasonCode(d.getReasonCode())
                .note(d.getNote())
                .startMonth(d.getStartMonth())
                .startYear(d.getStartYear())
                .endMonth(d.getEndMonth())
                .endYear(d.getEndYear())
                .active(d.getActive())
                .createdAt(d.getCreatedAt())
                .endedAt(d.getEndedAt())
                .build();
    }
}
