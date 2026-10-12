package com.schoolpay.dto;

import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PeakDayData {
    private Integer dayOfMonth;
    private Long paymentCount;
    private BigDecimal totalAmount;
}
