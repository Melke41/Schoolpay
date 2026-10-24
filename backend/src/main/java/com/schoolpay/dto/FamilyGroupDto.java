package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class FamilyGroupDto {
    private String parentPhone;
    private String parentName;
    private List<FamilyStudentItem> students;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class FamilyStudentItem {
        private Long studentId;
        private String fullName;
        private String grade;
        private int siblingOrder; // 1 = 1st, 2 = 2nd, etc.
        private BigDecimal siblingDiscountPercent;
        private boolean excludedFromSiblingDiscount;
    }
}
