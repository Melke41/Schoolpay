package com.schoolpay.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReminderResult {
    private Integer month;
    private Integer year;
    private String monthName;
    private Long schoolId;
    private String schoolName;
    private Integer totalStudentsChecked;
    private Integer totalWithUnpaidFees;
    private Integer totalReminded;  // has parent account
    private Integer totalSkipped;   // no parent account
    private Integer totalAlreadyPaid;
    private List<ReminderDetail> details;
    private LocalDateTime sentAt;
}
