package com.schoolpay.service;

import com.schoolpay.model.FeeType;
import com.schoolpay.model.Student;
import org.springframework.stereotype.Service;

import java.util.Collections;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Single source of truth for fee applicability rules across the application.
 *
 * Rules:
 * 1. Both student and fee type must be non-null and belong to the same school tenant.
 * 2. Both student and fee type must be active (isActive == true).
 * 3. A fee type of category "BUS" applies only if the student has hasBus == true.
 *    All other fee categories (such as "TUITION") apply to all active students in the school.
 */
@Service
public class FeeApplicabilityService {

    /**
     * Checks if a given fee type applies to the given student.
     */
    public boolean isApplicable(Student student, FeeType feeType) {
        if (student == null || feeType == null) {
            return false;
        }

        if (!Boolean.TRUE.equals(student.getIsActive()) || !Boolean.TRUE.equals(feeType.getIsActive())) {
            return false;
        }

        if (student.getSchool() == null || feeType.getSchool() == null
                || !student.getSchool().getId().equals(feeType.getSchool().getId())) {
            return false;
        }

        boolean hasBus = Boolean.TRUE.equals(student.getHasBus());
        boolean isBusFee = "BUS".equalsIgnoreCase(feeType.getType());

        return hasBus || !isBusFee;
    }

    /**
     * Filters a list of fee types down to those applicable to a student.
     */
    public List<FeeType> getApplicableFeeTypes(Student student, List<FeeType> feeTypes) {
        if (student == null || feeTypes == null || feeTypes.isEmpty()) {
            return Collections.emptyList();
        }

        return feeTypes.stream()
                .filter(ft -> isApplicable(student, ft))
                .collect(Collectors.toList());
    }
}
