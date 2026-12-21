package com.schoolpay.dto;

import java.math.BigDecimal;

/** Gross paid by families and principal credited to fees, grouped by method. */
public record DailyCollection(String method, long receipts, BigDecimal principal,
                              BigDecimal fees, BigDecimal gross) {}
