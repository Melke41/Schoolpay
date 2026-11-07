package com.schoolpay.fee;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.schoolpay.AbstractPostgresIT;
import com.schoolpay.dto.*;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.service.*;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.xssf.usermodel.XSSFSheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.MockedStatic;
import org.mockito.Mockito;
import org.skyscreamer.jsonassert.JSONAssert;
import org.skyscreamer.jsonassert.JSONCompareMode;
import org.springframework.beans.factory.annotation.Autowired;

import javax.sql.DataSource;
import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.sql.Connection;
import java.sql.Statement;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.*;

import static org.junit.jupiter.api.Assertions.assertNotNull;

/**
 * Task 0 Golden Regression Tests.
 *
 * Captures and asserts the exact JSON outputs of:
 * 1. Student Fee Status (Admin)
 * 2. Student Fee Status (Parent)
 * 3. Outstanding Fees Report Data
 * 4. Fee Collection Summary Data
 * 5. School Analytics (Collection rate, trend, top unpaid)
 * 6. Dashboard Stats
 * 7. Bulk Reminder Classification (SENT / SKIPPED / PAID)
 *
 * Seeded dataset: 2 schools, multiple grades, bus-enrolled and non-bus students,
 * cash and digital payments across 3 months.
 */
public class FeeModelGoldenRegressionTest extends AbstractPostgresIT {

    @Autowired
    private DataSource dataSource;

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired
    private FeeTypeRepository feeTypeRepository;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private ParentRepository parentRepository;

    @Autowired
    private StudentService studentService;

    @Autowired
    private ParentService parentService;

    @Autowired
    private ReportService reportService;

    @Autowired
    private AnalyticsService analyticsService;

    @Autowired
    private DashboardService dashboardService;

    @Autowired
    private NotificationService notificationService;

    private final ObjectMapper objectMapper = new ObjectMapper()
            .registerModule(new JavaTimeModule())
            .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS)
            .enable(SerializationFeature.INDENT_OUTPUT);

    private Long schoolAId;
    private Long schoolBId;
    private Long student1Id;
    private Long student2Id;
    private Long student3Id;
    private Long student4Id;
    private Long parentA1Id;
    private Long parentA2Id;

    private int curMonth;
    private int curYear;
    private int m1; // 2 months ago
    private int y1;
    private int m2; // 1 month ago
    private int y2;

    private MockedStatic<LocalDate> mockedLocalDate;

    @AfterEach
    void tearDown() {
        if (mockedLocalDate != null) {
            mockedLocalDate.close();
        }
    }

    @BeforeEach
    void setUpSeededData() throws Exception {
        LocalDate fixedDate = LocalDate.of(2026, 10, 23);
        mockedLocalDate = Mockito.mockStatic(LocalDate.class, Mockito.CALLS_REAL_METHODS);
        mockedLocalDate.when(LocalDate::now).thenReturn(fixedDate);

        // Reset DB tables and sequences
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {
            stmt.execute("TRUNCATE TABLE payments, students, fee_types, subscriptions, notifications, reminder_logs, audit_logs, import_jobs, admins, schools, parents RESTART IDENTITY CASCADE");
        }

        LocalDate now = LocalDate.now();
        curMonth = now.getMonthValue();
        curYear = now.getYear();

        YearMonth ymCurrent = YearMonth.of(curYear, curMonth);
        YearMonth ymMinus1 = ymCurrent.minusMonths(1);
        YearMonth ymMinus2 = ymCurrent.minusMonths(2);

        m2 = ymMinus1.getMonthValue();
        y2 = ymMinus1.getYear();
        m1 = ymMinus2.getMonthValue();
        y1 = ymMinus2.getYear();

        // 1. Seed School A & School B
        School schoolA = schoolRepository.save(School.builder()
                .name("Alpha Academy")
                .phone("0911000001")
                .subscriptionStatus("ACTIVE")
                .calendarType(CalendarType.GREGORIAN)
                .build());
        schoolAId = schoolA.getId();

        School schoolB = schoolRepository.save(School.builder()
                .name("Beta Academy")
                .phone("0911000002")
                .subscriptionStatus("ACTIVE")
                .calendarType(CalendarType.GREGORIAN)
                .build());
        schoolBId = schoolB.getId();

        // 2. Seed Fee Types for School A
        FeeType ftTuition5 = feeTypeRepository.save(FeeType.builder()
                .school(schoolA)
                .name("Grade 5 Tuition")
                .amount(new BigDecimal("500.00"))
                .type("TUITION")
                .academicYear("2025/2026")
                .isActive(true)
                .build());

        FeeType ftBus = feeTypeRepository.save(FeeType.builder()
                .school(schoolA)
                .name("School Bus Service")
                .amount(new BigDecimal("200.00"))
                .type("BUS")
                .academicYear("2025/2026")
                .isActive(true)
                .build());

        FeeType ftTuition4 = feeTypeRepository.save(FeeType.builder()
                .school(schoolA)
                .name("Grade 4 Tuition")
                .amount(new BigDecimal("450.00"))
                .type("TUITION")
                .academicYear("2025/2026")
                .isActive(true)
                .build());

        feeTypeRepository.save(FeeType.builder()
                .school(schoolA)
                .name("Old Inactive Lab Fee")
                .amount(new BigDecimal("100.00"))
                .type("TUITION")
                .academicYear("2024/2025")
                .isActive(false)
                .build());

        // Fee Type for School B
        feeTypeRepository.save(FeeType.builder()
                .school(schoolB)
                .name("School B Tuition")
                .amount(new BigDecimal("600.00"))
                .type("TUITION")
                .academicYear("2025/2026")
                .isActive(true)
                .build());

        // 3. Seed Parents
        Parent parentA1 = parentRepository.save(Parent.builder()
                .phone("0911223344")
                .name("Alemayehu Tadesse")
                .pinHash("$2a$10$dummyHashAlemayehu")
                .preferredLanguage("en")
                .build());
        parentA1Id = parentA1.getId();

        Parent parentA2 = parentRepository.save(Parent.builder()
                .phone("0922334455")
                .name("Bethlehem Haile")
                .pinHash("$2a$10$dummyHashBethlehem")
                .preferredLanguage("en")
                .build());
        parentA2Id = parentA2.getId();

        // 4. Seed Students
        Student st1 = studentRepository.save(Student.builder()
                .school(schoolA)
                .fullName("Kidus Alemayehu")
                .grade("Grade 5")
                .parentName("Alemayehu Tadesse")
                .parentPhone("0911223344")
                .hasBus(true)
                .isActive(true)
                .parent(parentA1)
                .build());
        student1Id = st1.getId();

        Student st2 = studentRepository.save(Student.builder()
                .school(schoolA)
                .fullName("Hanna Bethlehem")
                .grade("Grade 5")
                .parentName("Bethlehem Haile")
                .parentPhone("0922334455")
                .hasBus(false)
                .isActive(true)
                .parent(parentA2)
                .build());
        student2Id = st2.getId();

        Student st3 = studentRepository.save(Student.builder()
                .school(schoolA)
                .fullName("Yonas Girma")
                .grade("Grade 4")
                .parentName("Girma Assefa")
                .parentPhone("0933445566")
                .hasBus(true)
                .isActive(true)
                .parent(null)
                .build());
        student3Id = st3.getId();

        Student st4 = studentRepository.save(Student.builder()
                .school(schoolA)
                .fullName("Saron Bekele")
                .grade("Grade 4")
                .parentName("Bekele Worku")
                .parentPhone("0944556677")
                .hasBus(false)
                .isActive(false) // Inactive student
                .parent(null)
                .build());
        student4Id = st4.getId();

        // Student in School B (Multi-tenant check)
        studentRepository.save(Student.builder()
                .school(schoolB)
                .fullName("Liya Beta")
                .grade("Grade 5")
                .parentName("Beta Parent")
                .parentPhone("0955667788")
                .hasBus(false)
                .isActive(true)
                .build());

        // 5. Seed Payments across 3 months
        // Month 1 (m1, y1):
        // st1: Tuition (500, CASH) + Bus (200, TELEBIRR)
        paymentRepository.save(Payment.builder()
                .school(schoolA)
                .student(st1)
                .feeType(ftTuition5)
                .amount(new BigDecimal("500.00"))
                .status("PAID")
                .paymentMethod("CASH")
                .month(m1)
                .year(y1)
                .paidAt(LocalDateTime.of(y1, m1, 10, 10, 0))
                .build());

        paymentRepository.save(Payment.builder()
                .school(schoolA)
                .student(st1)
                .feeType(ftBus)
                .amount(new BigDecimal("200.00"))
                .status("PAID")
                .paymentMethod("TELEBIRR")
                .txRef("TX-GOLDEN-01")
                .month(m1)
                .year(y1)
                .paidAt(LocalDateTime.of(y1, m1, 11, 11, 0))
                .build());

        // st2: Tuition (500, CBE)
        paymentRepository.save(Payment.builder()
                .school(schoolA)
                .student(st2)
                .feeType(ftTuition5)
                .amount(new BigDecimal("500.00"))
                .status("PAID")
                .paymentMethod("CBE")
                .txRef("TX-GOLDEN-02")
                .month(m1)
                .year(y1)
                .paidAt(LocalDateTime.of(y1, m1, 12, 12, 0))
                .build());

        // Month 2 (m2, y2):
        // st1: Tuition (500, TELEBIRR), Bus unpaid
        paymentRepository.save(Payment.builder()
                .school(schoolA)
                .student(st1)
                .feeType(ftTuition5)
                .amount(new BigDecimal("500.00"))
                .status("PAID")
                .paymentMethod("TELEBIRR")
                .txRef("TX-GOLDEN-03")
                .month(m2)
                .year(y2)
                .paidAt(LocalDateTime.of(y2, m2, 10, 9, 30))
                .build());

        // Month 3 (curMonth, curYear):
        // st1: Bus (200, CASH), Tuition unpaid
        paymentRepository.save(Payment.builder()
                .school(schoolA)
                .student(st1)
                .feeType(ftBus)
                .amount(new BigDecimal("200.00"))
                .status("PAID")
                .paymentMethod("CASH")
                .month(curMonth)
                .year(curYear)
                .paidAt(LocalDateTime.of(curYear, curMonth, 5, 14, 0))
                .build());
    }

    @Test
    @DisplayName("Golden Snapshot: Admin Student Fee Status")
    void goldenTest_studentFeeStatusAdmin() throws Exception {
        StudentFeeStatusResponse statusSt1 = studentService.getStudentFeeStatus(student1Id, schoolAId);
        StudentFeeStatusResponse statusSt2 = studentService.getStudentFeeStatus(student2Id, schoolAId);

        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("student1_hasBus", statusSt1);
        snapshot.put("student2_noBus", statusSt2);

        assertGoldenSnapshot("golden_student_fee_status_admin.json", snapshot);
    }

    @Test
    @DisplayName("Golden Snapshot: Parent Student Fee Status")
    void goldenTest_studentFeeStatusParent() throws Exception {
        StudentFeeStatusResponse parentFeeStatus = parentService.getStudentFeeStatus(student1Id, parentA1Id);
        assertGoldenSnapshot("golden_student_fee_status_parent.json", parentFeeStatus);
    }

    @Test
    @DisplayName("Golden Snapshot: Outstanding Fees Report")
    void goldenTest_outstandingFeesReport() throws Exception {
        byte[] excelBytes = reportService.generateOutstandingFeesReport(schoolAId, curMonth, curYear, "excel");
        assertNotNull(excelBytes);

        List<Map<String, Object>> rows = new ArrayList<>();
        Double totalReported = 0.0;

        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(excelBytes))) {
            XSSFSheet sheet = wb.getSheet("Outstanding Fees");
            assertNotNull(sheet);

            for (int r = 5; r <= sheet.getLastRowNum(); r++) {
                Row row = sheet.getRow(r);
                if (row == null) continue;
                String cell0 = row.getCell(0) != null ? row.getCell(0).toString() : "";
                if (cell0.contains("Total Outstanding")) {
                    totalReported = row.getCell(6) != null ? row.getCell(6).getNumericCellValue() : 0.0;
                    break;
                }
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("studentName", row.getCell(1).getStringCellValue());
                item.put("grade", row.getCell(2).getStringCellValue());
                item.put("parentName", row.getCell(3).getStringCellValue());
                item.put("parentPhone", row.getCell(4).getStringCellValue());
                item.put("feeTypeName", row.getCell(5).getStringCellValue());
                item.put("amountDue", row.getCell(6).getNumericCellValue());
                item.put("status", row.getCell(7).getStringCellValue());
                rows.add(item);
            }
        }

        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("month", curMonth);
        snapshot.put("year", curYear);
        snapshot.put("totalOutstanding", totalReported);
        snapshot.put("items", rows);

        assertGoldenSnapshot("golden_outstanding_fees_report.json", snapshot);
    }

    @Test
    @DisplayName("Golden Snapshot: Fee Collection Summary")
    void goldenTest_feeCollectionSummary() throws Exception {
        byte[] excelBytes = reportService.generateFeeCollectionSummary(schoolAId, curMonth, curYear, "excel");
        assertNotNull(excelBytes);

        List<Map<String, Object>> feeTypeBreakdown = new ArrayList<>();
        try (XSSFWorkbook wb = new XSSFWorkbook(new ByteArrayInputStream(excelBytes))) {
            XSSFSheet sheet1 = wb.getSheet("Summary Stats");
            assertNotNull(sheet1);

            for (int r = 5; r <= sheet1.getLastRowNum(); r++) {
                Row row = sheet1.getRow(r);
                if (row == null) continue;
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("feeTypeName", row.getCell(0).getStringCellValue());
                item.put("category", row.getCell(1).getStringCellValue());
                item.put("expected", row.getCell(2).getNumericCellValue());
                item.put("collected", row.getCell(3).getNumericCellValue());
                item.put("rate", row.getCell(4).getStringCellValue());
                feeTypeBreakdown.add(item);
            }
        }

        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("month", curMonth);
        snapshot.put("year", curYear);
        snapshot.put("feeTypeSummary", feeTypeBreakdown);

        assertGoldenSnapshot("golden_fee_collection_summary.json", snapshot);
    }

    @Test
    @DisplayName("Golden Snapshot: School Analytics")
    void goldenTest_schoolAnalytics() throws Exception {
        SchoolAnalyticsResponse analytics = analyticsService.getSchoolAnalytics(schoolAId, curYear);
        assertGoldenSnapshot("golden_school_analytics.json", analytics);
    }

    @Test
    @DisplayName("Golden Snapshot: Dashboard Stats")
    void goldenTest_dashboardStats() throws Exception {
        DashboardStatsResponse stats = dashboardService.getDashboardStats(schoolAId);
        assertGoldenSnapshot("golden_dashboard_stats.json", stats);
    }

    @Test
    @DisplayName("Golden Snapshot: Bulk Reminder Classification")
    void goldenTest_bulkReminders() throws Exception {
        ReminderResult result = notificationService.sendBulkPaymentReminders(schoolAId, curMonth, curYear);
        assertGoldenSnapshot("golden_bulk_reminders.json", result);
    }

    private void assertGoldenSnapshot(String filename, Object actualObject) throws Exception {
        String actualJson = objectMapper.writeValueAsString(actualObject);

        // Normalize dynamic runtime timestamps (createdAt, updatedAt, sentAt)
        String normalizedJson = actualJson
                .replaceAll("\"createdAt\"\\s*:\\s*\"[^\"]+\"", "\"createdAt\" : \"2026-10-23T10:00:00\"")
                .replaceAll("\"updatedAt\"\\s*:\\s*\"[^\"]+\"", "\"updatedAt\" : \"2026-10-23T10:00:00\"")
                .replaceAll("\"sentAt\"\\s*:\\s*\"[^\"]+\"", "\"sentAt\" : \"2026-10-23T10:00:00\"")
                .replace("\"year\" : " + curYear, "\"year\" : 2026")
                .replace("\"month\" : " + curMonth, "\"month\" : 10")
                .replace("\"year\" : " + y1, "\"year\" : 2026")
                .replace("\"month\" : " + m1, "\"month\" : 8")
                .replace("\"year\" : " + y2, "\"year\" : 2026")
                .replace("\"month\" : " + m2, "\"month\" : 9");

        Path snapshotPath = Paths.get("src", "test", "resources", "golden-snapshots", filename);
        if (!Files.exists(snapshotPath)) {
            Files.createDirectories(snapshotPath.getParent());
            Files.writeString(snapshotPath, normalizedJson);
        }

        String expectedJson = Files.readString(snapshotPath);
        JSONAssert.assertEquals("Snapshot " + filename + " does not match!", expectedJson, normalizedJson, JSONCompareMode.LENIENT);
    }
}
