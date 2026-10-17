package com.schoolpay.service;

import com.schoolpay.dto.CsvImportResult;
import com.schoolpay.dto.CsvRowError;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.util.InputSanitizer;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Service
@Slf4j
public class CsvImportService {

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

    public CsvImportResult importStudents(
            MultipartFile file,
            Long schoolId,
            String actorPhone) throws IOException {

        // Validate file
        validateCsvFile(file);

        School school = schoolRepository
            .findById(schoolId)
            .orElseThrow(() -> 
                new ResourceNotFoundException(
                    "School not found"));

        CsvImportResult result = new CsvImportResult();
        List<CsvRowError> errors = new ArrayList<>();
        List<String> importedNames = new ArrayList<>();
        int rowNumber = 0;
        int successCount = 0;
        int errorCount = 0;
        int skippedCount = 0;

        // Parse CSV
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(
                    file.getInputStream(),
                    StandardCharsets.UTF_8))) {

            String headerLine = reader.readLine();
            if (headerLine == null) {
                throw new IllegalArgumentException(
                    "CSV file is empty");
            }

            // Remove UTF-8 BOM if present
            if (headerLine.startsWith("\uFEFF")) {
                headerLine = headerLine.substring(1);
            }

            // Validate header
            validateCsvHeader(headerLine);

            String line;
            while ((line = reader.readLine()) != null) {
                rowNumber++;
                if (line.trim().isEmpty()) continue;

                try {
                    Student student = parseStudentRow(
                        line, rowNumber, school);

                    // Check for duplicate by name 
                    // + parent phone in same school
                    boolean exists = studentRepository
                        .existsBySchoolIdAndFullNameAndParentPhone(
                            schoolId,
                            student.getFullName(),
                            student.getParentPhone());

                    if (exists) {
                        skippedCount++;
                        log.debug("Skipped duplicate: {}", 
                            student.getFullName());
                        continue;
                    }

                    studentRepository.save(student);
                    successCount++;

                    if (importedNames.size() < 10) {
                        importedNames.add(
                            student.getFullName());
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
                    log.debug("CSV row {} error: {}", 
                        rowNumber, e.getMessage());
                }
            }
        }

        // Build result
        result.setTotalRows(rowNumber);
        result.setSuccessCount(successCount);
        result.setErrorCount(errorCount);
        result.setSkippedCount(skippedCount);
        result.setErrors(errors);
        result.setImportedNames(importedNames);
        result.setImportedAt(LocalDateTime.now());
        result.setImportedBy(actorPhone);

        // Create notification
        if (notificationCenterService != null) {
            try {
                notificationCenterService.createNotification(
                    schoolId,
                    "STUDENT_ADDED",
                    "Bulk Import Complete",
                    String.format(
                        "%d students imported, %d skipped, " +
                        "%d errors",
                        successCount, skippedCount, errorCount),
                    null,
                    "IMPORT"
                );
            } catch (Exception e) {
                log.warn("Failed to create bulk import notification: {}", e.getMessage());
            }
        }

        // Audit log
        if (auditLogService != null) {
            try {
                auditLogService.logAdminAction(
                    actorPhone, "SCHOOL_ADMIN", null, schoolId,
                    "BULK_STUDENT_IMPORT", "STUDENT", null,
                    null, result, "system");
            } catch (Exception e) {
                log.warn("Failed to create audit log for bulk import: {}", e.getMessage());
            }
        }

        log.info("CSV import complete for school {}: " +
            "{} imported, {} skipped, {} errors",
            schoolId, successCount, 
            skippedCount, errorCount);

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
                "full_name, grade, parent_name, " +
                "parent_phone");
        }

        String fullName = parts[0].trim()
            .replaceAll("\"", "");
        String grade = parts[1].trim()
            .replaceAll("\"", "");
        String parentName = parts[2].trim()
            .replaceAll("\"", "");
        String parentPhone = parts[3].trim()
            .replaceAll("\"", "");
        String hasBusStr = parts.length > 4 
            ? parts[4].trim().replaceAll("\"", "") 
            : "no";

        // Validate required fields
        if (fullName.isEmpty()) {
            throw new IllegalArgumentException(
                "full_name is required");
        }
        if (grade.isEmpty()) {
            throw new IllegalArgumentException(
                "grade is required");
        }
        if (parentName.isEmpty()) {
            throw new IllegalArgumentException(
                "parent_name is required");
        }
        if (parentPhone.isEmpty()) {
            throw new IllegalArgumentException(
                "parent_phone is required");
        }

        // Sanitize
        if (inputSanitizer != null) {
            fullName = inputSanitizer.sanitizeName(fullName);
            grade = inputSanitizer.sanitizeGrade(grade);
            parentName = inputSanitizer.sanitizeName(parentName);
            parentPhone = inputSanitizer.sanitizePhone(parentPhone);
        }

        // Parse hasBus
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
            throw new IllegalArgumentException(
                "CSV file is required");
        }

        // Max 5MB for CSV
        if (file.getSize() > 5 * 1024 * 1024) {
            throw new IllegalArgumentException(
                "CSV file must be under 5MB");
        }

        // Must be CSV
        String filename = file.getOriginalFilename();
        if (filename == null || 
                !filename.toLowerCase()
                    .endsWith(".csv")) {
            throw new IllegalArgumentException(
                "File must be a .csv file");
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
                "full_name, grade, parent_name, " +
                "parent_phone. " +
                "Download the template to see " +
                "the correct format.");
        }
    }
}
