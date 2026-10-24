package com.schoolpay.fee;

import com.schoolpay.model.AdjustmentSource;
import com.schoolpay.model.DiscountType;
import lombok.Builder;
import lombok.Value;

import java.math.BigDecimal;

@Value
@Builder
public class DiscountCandidate {
    AdjustmentSource source;
    DiscountType discountType;
    BigDecimal value;
    String reasonCode;
    String note;
    Long studentDiscountId;
}
