package com.schoolpay.dto;

import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MonthlyCollectionData {
    private Integer month;
    private String monthName;
    private BigDecimal totalCollected;
    private Long paymentCount;
    private Long studentsPaid;
    private Double collectionRate; // percentage
}
