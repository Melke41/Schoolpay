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
public class CsvImportResult {
    private Integer totalRows;
    private Integer successCount;
    private Integer errorCount;
    private Integer skippedCount; // duplicates
    private List<CsvRowError> errors;
    private List<String> importedNames; // first 10
    private LocalDateTime importedAt;
    private String importedBy;
}
