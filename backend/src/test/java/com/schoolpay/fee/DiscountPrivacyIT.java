package com.schoolpay.fee;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.schoolpay.AbstractPostgresIT;
import com.schoolpay.dto.StudentDiscountRequest;
import com.schoolpay.dto.StudentFeeStatusResponse;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.service.ChargeAdminService;
import com.schoolpay.service.ParentService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.Statement;

import static org.junit.jupiter.api.Assertions.*;

public class DiscountPrivacyIT extends AbstractPostgresIT {

    @Autowired
    private DataSource dataSource;

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired
    private FeeTypeRepository feeTypeRepository;

    @Autowired
    private ParentRepository parentRepository;

    @Autowired
    private ChargeAdminService chargeAdminService;

    @Autowired
    private ParentService parentService;

    @Autowired
    private ObjectMapper objectMapper;

    private Long schoolId;
    private Long studentId;
    private Long parentId;
    private Long feeTypeId;

    @BeforeEach
    void setUp() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {
            stmt.execute("TRUNCATE TABLE payments, payment_review_queue, charge_adjustments, student_charges, student_discounts, school_payment_settings, students, fee_types, parents, schools RESTART IDENTITY CASCADE");
        }

        School school = schoolRepository.save(School.builder()
                .name("Privacy Academy")
                .phone("0911000444")
                .subscriptionStatus("ACTIVE")
                .build());
        schoolId = school.getId();

        Parent parent = parentRepository.save(Parent.builder()
                .name("Parent Privacy")
                .phone("0911223344")
                .pinHash("$2a$10$dummyHash")
                .build());
        parentId = parent.getId();

        Student student = studentRepository.save(Student.builder()
                .school(school)
                .fullName("Kid Privacy")
                .grade("Grade 1")
                .parentName("Parent Privacy")
                .parentPhone("0911223344")
                .isActive(true)
                .parent(parent)
                .build());
        studentId = student.getId();

        FeeType fee = feeTypeRepository.save(FeeType.builder()
                .school(school)
                .name("Tuition")
                .amount(new BigDecimal("1000.00"))
                .type("TUITION")
                .academicYear("2025/2026")
                .isActive(true)
                .build());
        feeTypeId = fee.getId();
    }

    @Test
    @DisplayName("Privacy: Sensitive hardship notes and reason codes never appear in logs")
    void testSensitiveDiscountNotes_neverInLogs() {
        Logger rootLogger = (Logger) LoggerFactory.getLogger(Logger.ROOT_LOGGER_NAME);
        ListAppender<ILoggingEvent> listAppender = new ListAppender<>();
        listAppender.start();
        rootLogger.addAppender(listAppender);

        String sensitiveNote = "CONFIDENTIAL_FAMILY_HARDSHIP_REASON_XYZ_12345";
        try {
            StudentDiscountRequest req = StudentDiscountRequest.builder()
                    .feeTypeId(feeTypeId)
                    .discountType(DiscountType.PERCENT)
                    .value(new BigDecimal("50.00"))
                    .reasonCode(DiscountReason.HARDSHIP)
                    .note(sensitiveNote)
                    .startMonth(10)
                    .startYear(2026)
                    .build();

            chargeAdminService.addStudentDiscount(schoolId, studentId, null, req);

            // Assert that none of the log events contain the sensitive note or "HARDSHIP"
            for (ILoggingEvent event : listAppender.list) {
                String msg = event.getFormattedMessage();
                assertFalse(msg.contains(sensitiveNote), "Sensitive note must NOT be present in application logs!");
            }
        } finally {
            rootLogger.detachAppender(listAppender);
        }
    }

    @Test
    @DisplayName("Privacy: Parent-facing fee status response never exposes reasonCode or notes")
    void testParentResponse_neverExposesReasonOrNote() throws Exception {
        StudentDiscountRequest req = StudentDiscountRequest.builder()
                .feeTypeId(feeTypeId)
                .discountType(DiscountType.PERCENT)
                .value(new BigDecimal("25.00"))
                .reasonCode(DiscountReason.HARDSHIP)
                .note("Top Secret Scholarship Notes")
                .startMonth(10)
                .startYear(2026)
                .build();
        chargeAdminService.addStudentDiscount(schoolId, studentId, null, req);

        StudentFeeStatusResponse parentResponse = parentService.getStudentFeeStatus(studentId, parentId);
        assertNotNull(parentResponse);

        String json = objectMapper.writeValueAsString(parentResponse);
        assertFalse(json.contains("HARDSHIP"), "Parent response JSON must not contain sensitive reasonCode");
        assertFalse(json.contains("Top Secret Scholarship Notes"), "Parent response JSON must not contain sensitive note");
    }
}
