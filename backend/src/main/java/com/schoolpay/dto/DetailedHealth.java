package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DetailedHealth {
    private String status;
    private LocalDateTime timestamp;
    private String database;
    private String connectionPool;
    private Long schoolCount;
    private Long paymentsToday;
}
