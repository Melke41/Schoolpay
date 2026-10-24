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
public class RecalculatePreviewResponse {
    private Integer month;
    private Integer year;
    private int affectedCount;
    private BigDecimal totalChange;
    private List<FamilyGroupDto> familyGroups;
    private List<ChargeDiffDto> diffs;
}
