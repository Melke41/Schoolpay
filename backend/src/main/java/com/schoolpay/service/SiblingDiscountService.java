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
     * Evaluates configured categories, ordering modes, and tiered percentages.
     */
    @Transactional(readOnly = true)
    public Optional<DiscountCandidate> evaluateSiblingDiscount(Student student, FeeType feeType) {
        if (student == null || feeType == null) {
            return Optional.empty();
        }

        Long schoolId = student.getSchool().getId();
        SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId).orElse(null);
        if (settings == null || !Boolean.TRUE.equals(settings.getSiblingDiscountEnabled())) {
            return Optional.empty();
        }

        // 1. Fee category scoping
        String allowedCategories = settings.getSiblingFeeCategories();
        if (allowedCategories == null || allowedCategories.isBlank()) {
            allowedCategories = "TUITION";
        }
        Set<String> categories = Arrays.stream(allowedCategories.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .map(String::toUpperCase)
                .collect(Collectors.toSet());

        String feeTypeCat = feeType.getType() != null ? feeType.getType().trim().toUpperCase() : "";
        if (!categories.contains(feeTypeCat)) {
            return Optional.empty();
        }

        // 2. Student exclusion flag
        if (Boolean.TRUE.equals(student.getExcludeFromSiblingDiscount())) {
            return Optional.empty();
        }

        String normalizedPhone = PhoneNormalizer.normalize(student.getParentPhone());
        if (normalizedPhone.isBlank()) {
            return Optional.empty();
        }

        List<Student> allActive = studentRepository.findBySchoolIdAndIsActiveTrue(schoolId);
        Comparator<Student> comparator = getStudentComparator(settings.getSiblingOrdering());

        List<Student> familySiblings = allActive.stream()
                .filter(s -> !Boolean.TRUE.equals(s.getExcludeFromSiblingDiscount()))
                .filter(s -> normalizedPhone.equals(PhoneNormalizer.normalize(s.getParentPhone())))
                .sorted(comparator)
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
        } else if (index == 2) {
            percent = settings.getSibling3rdPlusPercent();
        } else {
            // index >= 3 (4th child and later)
            percent = settings.getSibling4thPlusPercent() != null
                    ? settings.getSibling4thPlusPercent()
                    : settings.getSibling3rdPlusPercent();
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

    private Comparator<Student> getStudentComparator(String orderingMode) {
        String mode = orderingMode != null ? orderingMode.trim().toUpperCase() : "OLDEST_FIRST";
        switch (mode) {
            case "YOUNGEST_FIRST":
                return Comparator.comparing(Student::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(Comparator.comparing(Student::getId).reversed());
            case "HIGHEST_GRADE_FIRST":
                return Comparator.comparing((Student s) -> extractGradeLevel(s.getGrade()), Comparator.reverseOrder())
                        .thenComparing(Student::getCreatedAt, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(Student::getId);
            case "OLDEST_FIRST":
            default:
                return Comparator.comparing(Student::getCreatedAt, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(Student::getId);
        }
    }

    private int extractGradeLevel(String grade) {
        if (grade == null || grade.isBlank()) return 0;
        String digits = grade.replaceAll("\\D+", "");
        if (!digits.isEmpty()) {
            try {
                return Integer.parseInt(digits);
            } catch (NumberFormatException ignored) {}
        }
        // Kindergarten / Nursery mappings if any
        String lower = grade.toLowerCase();
        if (lower.contains("kg") || lower.contains("nursery") || lower.contains("pre")) return 0;
        return 1;
    }

    /**
     * Groups all active students in a school by normalized parent phone for previewing family groups.
     */
    @Transactional(readOnly = true)
    public Map<String, List<Student>> getFamilyGroups(Long schoolId) {
        List<Student> activeStudents = studentRepository.findBySchoolIdAndIsActiveTrue(schoolId);
        SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId).orElse(null);
        String orderingMode = settings != null ? settings.getSiblingOrdering() : "OLDEST_FIRST";
        Comparator<Student> comparator = getStudentComparator(orderingMode);

        Map<String, List<Student>> groups = new LinkedHashMap<>();

        for (Student student : activeStudents) {
            String norm = PhoneNormalizer.normalize(student.getParentPhone());
            if (norm.isBlank()) {
                norm = "UNKNOWN_" + student.getId();
            }
            groups.computeIfAbsent(norm, k -> new ArrayList<>()).add(student);
        }

        // Sort each family by configured ordering comparator
        for (List<Student> family : groups.values()) {
            family.sort(comparator);
        }

        return groups;
    }
}
