package com.schoolpay.dto;

import com.schoolpay.model.DiscountReason;
import com.schoolpay.model.DiscountType;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StudentDiscountResponse {
    private Long id;
    private Long studentId;
    private Long feeTypeId;
    private String feeTypeName;
    private DiscountType discountType;
    private BigDecimal value;
    private DiscountReason reasonCode;
    private String note;
    private Integer startMonth;
    private Integer startYear;
    private Integer endMonth;
    private Integer endYear;
    private Boolean active;
    private LocalDateTime createdAt;
    private LocalDateTime endedAt;
}
