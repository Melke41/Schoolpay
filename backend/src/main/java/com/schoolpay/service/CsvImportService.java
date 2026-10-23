package com.schoolpay.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.schoolpay.dto.CsvImportResult;
import com.schoolpay.dto.CsvRowError;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.ImportJob;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.repository.ImportJobRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.util.AuditDiff;
import com.schoolpay.util.InputSanitizer;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

import com.schoolpay.annotation.CrossTenantAccess;

@Service
@Slf4j
@CrossTenantAccess(reason = "Async CSV background import processing and test fallback")
public class CsvImportService {

    @Autowired
    private ImportJobRepository importJobRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired
    private InputSanitizer inputSanitizer;

    @Autowired(required = false)
    private NotificationCenterService notificationCenterService;

    @Autowired(required = false)
    private AuditLogService auditLogService;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    @Lazy
    private CsvImportService self;

    private static final int CHUNK_SIZE = 50;

    /**
     * Step 1: Accept file, count rows, create job, return immediately.
     * Actual processing happens in background.
     */
    public ImportJob initiateImport(
            MultipartFile file,
            Long schoolId,
            String actorPhone) throws IOException {

        validateCsvFile(file);

        List<String> rows = new ArrayList<>();
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(
                        file.getInputStream(),
                        StandardCharsets.UTF_8))) {

            String headerLine = reader.readLine();
            if (headerLine == null) {
                throw new IllegalArgumentException("CSV file is empty");
            }
            if (headerLine.startsWith("\uFEFF")) {
                headerLine = headerLine.substring(1);
            }
            validateCsvHeader(headerLine);

            String line;
            while ((line = reader.readLine()) != null) {
                if (!line.trim().isEmpty()) {
                    rows.add(line);
                }
            }
        }

        if (rows.isEmpty()) {
            throw new IllegalArgumentException("CSV file has no data rows");
        }

        ImportJob job = new ImportJob();
        job.setSchoolId(schoolId);
        job.setStatus("QUEUED");
        job.setTotalRows(rows.size());
        job.setProcessedRows(0);
        job.setSuccessCount(0);
        job.setErrorCount(0);
        job.setSkippedCount(0);
        job.setInitiatedBy(actorPhone);
        job = importJobRepository.save(job);

        // Process asynchronously via Spring proxy if available
        CsvImportService executor = (self != null) ? self : this;
        executor.processImportAsync(job.getId(), rows, schoolId, actorPhone);

        log.info("Import job {} created for school {} — {} rows queued",
                job.getId(), schoolId, rows.size());

        return job;
    }

    /**
     * Step 2: Process rows in background in chunks of 50.
     */
    @Async
    public void processImportAsync(
            Long jobId,
            List<String> rows,
            Long schoolId,
            String actorPhone) {

        ImportJob job = importJobRepository.findByIdAndSchoolId(jobId, schoolId)
                .or(() -> importJobRepository.findById(jobId))
                .orElse(null);
        if (job == null) return;

        School school = schoolRepository.findById(schoolId).orElse(null);
        if (school == null) {
            job.setStatus("FAILED");
            importJobRepository.save(job);
            return;
        }

        job.setStatus("PROCESSING");
        job.setStartedAt(LocalDateTime.now());
        importJobRepository.save(job);

        List<CsvRowError> errors = new ArrayList<>();
        int rowNumber = 0;
        int successCount = 0;
        int errorCount = 0;
        int skippedCount = 0;

        for (int i = 0; i < rows.size(); i += CHUNK_SIZE) {
            int end = Math.min(i + CHUNK_SIZE, rows.size());
            List<String> chunk = rows.subList(i, end);

            for (String line : chunk) {
                rowNumber++;
                try {
                    Student student = parseStudentRow(line, rowNumber, school);

                    boolean exists = studentRepository.existsBySchoolIdAndFullNameAndParentPhone(
                            schoolId,
                            student.getFullName(),
                            student.getParentPhone());

                    if (exists) {
                        skippedCount++;
                    } else {
                        studentRepository.save(student);
                        successCount++;
                    }

                } catch (Exception e) {
                    errorCount++;
                    if (errors.size() < 50) {
                        CsvRowError error = new CsvRowError();
                        error.setRowNumber(rowNumber);
                        error.setRowData(line.length() > 100
                                ? line.substring(0, 100) + "..."
                                : line);
                        error.setErrorMessage(e.getMessage());
                        errors.add(error);
                    }
                }
            }

            // Update progress after each chunk
            job.setProcessedRows(rowNumber);
            job.setSuccessCount(successCount);
            job.setErrorCount(errorCount);
            job.setSkippedCount(skippedCount);
            importJobRepository.save(job);

            log.debug("Import job {}: processed {}/{} rows", jobId, rowNumber, rows.size());
        }

        // Finalize job
        try {
            job.setStatus("COMPLETE");
            job.setCompletedAt(LocalDateTime.now());
            job.setErrorsJson(objectMapper.writeValueAsString(errors));
            importJobRepository.save(job);
        } catch (Exception e) {
            log.error("Failed to finalize import job {}: {}", jobId, e.getMessage());
            job.setStatus("FAILED");
            importJobRepository.save(job);
        }

        // Notify
        if (notificationCenterService != null) {
            try {
                notificationCenterService.createNotification(
                        schoolId,
                        "STUDENT_ADDED",
                        "Bulk Import Complete",
                        String.format("%d imported, %d skipped, %d errors",
                                successCount, skippedCount, errorCount),
                        null, "IMPORT"
                );
            } catch (Exception e) {
                log.warn("Failed to create bulk import notification: {}", e.getMessage());
            }
        }

        // Audit log with slim diff
        if (auditLogService != null) {
            try {
                auditLogService.logAdminAction(
                        actorPhone, "SCHOOL_ADMIN",
                        null, schoolId,
                        "BULK_STUDENT_IMPORT", "STUDENT",
                        null, null,
                        AuditDiff.of(
                                "imported", successCount,
                                "skipped", skippedCount,
                                "errors", errorCount),
                        "system");
            } catch (Exception e) {
                log.warn("Failed to create audit log for bulk import: {}", e.getMessage());
            }
        }

        log.info("Import job {} complete: {} imported, {} skipped, {} errors",
                jobId, successCount, skippedCount, errorCount);
    }

    /**
     * Step 3: Poll for job status
     */
    public ImportJob getJobStatus(Long jobId, Long schoolId) {
        return importJobRepository
                .findByIdAndSchoolId(jobId, schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("Import job not found"));
    }

    /**
     * Get recent import history for school
     */
    public List<ImportJob> getImportHistory(Long schoolId) {
        return importJobRepository
                .findBySchoolIdOrderByCreatedAtDesc(schoolId)
                .stream()
                .limit(10)
                .collect(Collectors.toList());
    }

    /**
     * Synchronous import for test compatibility
     */
    public CsvImportResult importStudents(
            MultipartFile file,
            Long schoolId,
            String actorPhone) throws IOException {

        validateCsvFile(file);

        School school = schoolRepository
                .findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        CsvImportResult result = new CsvImportResult();
        List<CsvRowError> errors = new ArrayList<>();
        List<String> importedNames = new ArrayList<>();
        int rowNumber = 0;
        int successCount = 0;
        int errorCount = 0;
        int skippedCount = 0;

        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(
                        file.getInputStream(),
                        StandardCharsets.UTF_8))) {

            String headerLine = reader.readLine();
            if (headerLine == null) {
                throw new IllegalArgumentException("CSV file is empty");
            }
            if (headerLine.startsWith("\uFEFF")) {
                headerLine = headerLine.substring(1);
            }
            validateCsvHeader(headerLine);

            String line;
            while ((line = reader.readLine()) != null) {
                rowNumber++;
                if (line.trim().isEmpty()) continue;

                try {
                    Student student = parseStudentRow(line, rowNumber, school);

                    boolean exists = studentRepository
                            .existsBySchoolIdAndFullNameAndParentPhone(
                                    schoolId,
                                    student.getFullName(),
                                    student.getParentPhone());

                    if (exists) {
                        skippedCount++;
                        continue;
                    }

                    studentRepository.save(student);
                    successCount++;

                    if (importedNames.size() < 10) {
                        importedNames.add(student.getFullName());
                    }

                } catch (Exception e) {
                    errorCount++;
                    CsvRowError error = new CsvRowError();
                    error.setRowNumber(rowNumber);
                    error.setRowData(line.length() > 100
                            ? line.substring(0, 100) + "..."
                            : line);
                    error.setErrorMessage(e.getMessage());
                    errors.add(error);
                }
            }
        }

        result.setTotalRows(rowNumber);
        result.setSuccessCount(successCount);
        result.setErrorCount(errorCount);
        result.setSkippedCount(skippedCount);
        result.setErrors(errors);
        result.setImportedNames(importedNames);
        result.setImportedAt(LocalDateTime.now());
        result.setImportedBy(actorPhone);

        if (notificationCenterService != null) {
            try {
                notificationCenterService.createNotification(
                        schoolId,
                        "STUDENT_ADDED",
                        "Bulk Import Complete",
                        String.format("%d imported, %d skipped, %d errors",
                                successCount, skippedCount, errorCount),
                        null,
                        "IMPORT"
                );
            } catch (Exception e) {
                log.warn("Failed to create bulk import notification: {}", e.getMessage());
            }
        }

        if (auditLogService != null) {
            try {
                auditLogService.logAdminAction(
                        actorPhone, "SCHOOL_ADMIN", null, schoolId,
                        "BULK_STUDENT_IMPORT", "STUDENT", null,
                        null,
                        AuditDiff.of(
                                "imported", successCount,
                                "skipped", skippedCount,
                                "errors", errorCount),
                        "system");
            } catch (Exception e) {
                log.warn("Failed to create audit log for bulk import: {}", e.getMessage());
            }
        }

        return result;
    }

    private Student parseStudentRow(
            String line,
            int rowNumber,
            School school) {

        String[] parts = line.split(",", -1);

        if (parts.length < 4) {
            throw new IllegalArgumentException(
                    "Row must have at least 4 columns: " +
                            "full_name, grade, parent_name, parent_phone");
        }

        String fullName = parts[0].trim().replaceAll("\"", "");
        String grade = parts[1].trim().replaceAll("\"", "");
        String parentName = parts[2].trim().replaceAll("\"", "");
        String parentPhone = parts[3].trim().replaceAll("\"", "");
        String hasBusStr = parts.length > 4
                ? parts[4].trim().replaceAll("\"", "")
                : "no";

        if (fullName.isEmpty()) {
            throw new IllegalArgumentException("full_name is required");
        }
        if (grade.isEmpty()) {
            throw new IllegalArgumentException("grade is required");
        }
        if (parentName.isEmpty()) {
            throw new IllegalArgumentException("parent_name is required");
        }
        if (parentPhone.isEmpty()) {
            throw new IllegalArgumentException("parent_phone is required");
        }

        if (inputSanitizer != null) {
            fullName = inputSanitizer.sanitizeName(fullName);
            grade = inputSanitizer.sanitizeGrade(grade);
            parentName = inputSanitizer.sanitizeName(parentName);
            parentPhone = inputSanitizer.sanitizePhone(parentPhone);
        }

        boolean hasBus = hasBusStr.equalsIgnoreCase("yes")
                || hasBusStr.equalsIgnoreCase("true")
                || hasBusStr.equals("1");

        Student student = new Student();
        student.setSchool(school);
        student.setFullName(fullName);
        student.setGrade(grade);
        student.setParentName(parentName);
        student.setParentPhone(parentPhone);
        student.setHasBus(hasBus);
        student.setIsActive(true);

        return student;
    }

    private void validateCsvFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException("CSV file is required");
        }

        if (file.getSize() > 5 * 1024 * 1024) {
            throw new IllegalArgumentException("CSV file must be under 5MB");
        }

        String filename = file.getOriginalFilename();
        if (filename == null || !filename.toLowerCase().endsWith(".csv")) {
            throw new IllegalArgumentException("File must be a .csv file");
        }
    }

    private void validateCsvHeader(String headerLine) {
        String normalized = headerLine
                .toLowerCase()
                .replaceAll("\"", "")
                .replaceAll("\\s", "");

        if (!normalized.contains("full_name") ||
                !normalized.contains("grade") ||
                !normalized.contains("parent_name") ||
                !normalized.contains("parent_phone")) {
            throw new IllegalArgumentException(
                    "CSV header must contain: " +
                            "full_name, grade, parent_name, parent_phone. " +
                            "Download the template to see the correct format.");
        }
    }
}
