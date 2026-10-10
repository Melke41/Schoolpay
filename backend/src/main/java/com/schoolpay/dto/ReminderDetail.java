package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReminderDetail {
    private Long studentId;
    private String studentName;
    private String grade;
    private String parentPhone;    // null if no parent
    private Boolean hasParentAccount;
    private List<String> unpaidFeeNames;
    private BigDecimal totalOutstanding;
    private String reminderStatus; // "SENT", "SKIPPED", "PAID"
}
