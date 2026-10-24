package com.schoolpay.fee;

import lombok.Builder;
import lombok.Value;

import java.math.BigDecimal;
import java.util.List;

@Value
@Builder
public class DiscountCalculationResult {
    BigDecimal baseAmount;
    BigDecimal discountTotal;
    BigDecimal amountDue;
    List<AdjustmentItem> adjustments;
}
