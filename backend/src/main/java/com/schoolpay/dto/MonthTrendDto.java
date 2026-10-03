package com.schoolpay.dto;

import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MonthTrendDto {
    private String monthName;
    private Integer month;
    private Integer year;
    private BigDecimal totalCollected;
}
