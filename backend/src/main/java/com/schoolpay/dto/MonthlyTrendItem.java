package com.schoolpay.dto;

import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MonthlyTrendItem {
    private Integer month;
    private Integer year;
    private String monthName;
    private BigDecimal totalCollected;
    private Integer paymentCount;
}
