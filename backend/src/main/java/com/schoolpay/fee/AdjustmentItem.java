package com.schoolpay.fee;

import com.schoolpay.model.AdjustmentSource;
import com.schoolpay.model.AdjustmentType;
import lombok.Builder;
import lombok.Value;

import java.math.BigDecimal;

@Value
@Builder
public class AdjustmentItem {
    AdjustmentType type;
    BigDecimal amount;
    AdjustmentSource source;
    String reasonCode;
    String note;
    Long studentDiscountId;
}
