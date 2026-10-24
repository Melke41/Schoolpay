package com.schoolpay.service;

import com.schoolpay.fee.DiscountCandidate;
import com.schoolpay.model.AdjustmentSource;
import com.schoolpay.model.DiscountType;
import com.schoolpay.model.FeeType;
import com.schoolpay.model.SchoolPaymentSettings;
import com.schoolpay.model.Student;
import com.schoolpay.repository.SchoolPaymentSettingsRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.util.PhoneNormalizer;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class SiblingDiscountService {

    private final StudentRepository studentRepository;
    private final SchoolPaymentSettingsRepository schoolPaymentSettingsRepository;

    /**
     * Determines whether a student is eligible for a sibling discount for a given fee type.
     * Sibling discounts only apply to TUITION fees.
     */
    @Transactional(readOnly = true)
    public Optional<DiscountCandidate> evaluateSiblingDiscount(Student student, FeeType feeType) {
        if (student == null || feeType == null) {
            return Optional.empty();
        }

        // Must be in TUITION category
        if (feeType.getType() == null || !"TUITION".equalsIgnoreCase(feeType.getType())) {
            return Optional.empty();
        }

        // Student explicitly excluded from sibling discount
        if (Boolean.TRUE.equals(student.getExcludeFromSiblingDiscount())) {
            return Optional.empty();
        }

        Long schoolId = student.getSchool().getId();
        SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId).orElse(null);
        if (settings == null || !Boolean.TRUE.equals(settings.getSiblingDiscountEnabled())) {
            return Optional.empty();
        }

        String normalizedPhone = PhoneNormalizer.normalize(student.getParentPhone());
        if (normalizedPhone.isBlank()) {
            return Optional.empty();
        }

        List<Student> allActive = studentRepository.findBySchoolIdAndIsActiveTrue(schoolId);
        List<Student> familySiblings = allActive.stream()
                .filter(s -> !Boolean.TRUE.equals(s.getExcludeFromSiblingDiscount()))
                .filter(s -> normalizedPhone.equals(PhoneNormalizer.normalize(s.getParentPhone())))
                .sorted(Comparator.comparing(Student::getCreatedAt, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(Student::getId))
                .toList();

        int index = -1;
        for (int i = 0; i < familySiblings.size(); i++) {
            if (familySiblings.get(i).getId().equals(student.getId())) {
                index = i;
                break;
            }
        }

        if (index <= 0) {
            // First child (index 0) or not found: pays full price
            return Optional.empty();
        }

        BigDecimal percent;
        if (index == 1) {
            percent = settings.getSibling2ndPercent();
        } else {
            percent = settings.getSibling3rdPlusPercent();
        }

        if (percent == null || percent.compareTo(BigDecimal.ZERO) <= 0) {
            return Optional.empty();
        }

        return Optional.of(DiscountCandidate.builder()
                .source(AdjustmentSource.SIBLING_RULE)
                .discountType(DiscountType.PERCENT)
                .value(percent)
                .reasonCode("SIBLING_RULE")
                .note("Sibling order " + (index + 1))
                .build());
    }

    /**
     * Groups all active students in a school by normalized parent phone for previewing family groups.
     */
    @Transactional(readOnly = true)
    public Map<String, List<Student>> getFamilyGroups(Long schoolId) {
        List<Student> activeStudents = studentRepository.findBySchoolIdAndIsActiveTrue(schoolId);
        Map<String, List<Student>> groups = new LinkedHashMap<>();

        for (Student student : activeStudents) {
            String norm = PhoneNormalizer.normalize(student.getParentPhone());
            if (norm.isBlank()) {
                norm = "UNKNOWN_" + student.getId();
            }
            groups.computeIfAbsent(norm, k -> new ArrayList<>()).add(student);
        }

        // Sort each family by createdAt ASC, id ASC
        for (List<Student> family : groups.values()) {
            family.sort(Comparator.comparing(Student::getCreatedAt, Comparator.nullsLast(Comparator.naturalOrder()))
                    .thenComparing(Student::getId));
        }

        return groups;
    }
}
