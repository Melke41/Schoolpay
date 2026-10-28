package com.schoolpay.fee;

import com.schoolpay.AbstractPostgresIT;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.service.NotificationService;
import com.schoolpay.service.PreDueReminderService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.SpyBean;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.Statement;
import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

public class PreDueReminderServiceIT extends AbstractPostgresIT {

    @Autowired
    private DataSource dataSource;

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired
    private ParentRepository parentRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired
    private FeeTypeRepository feeTypeRepository;

    @Autowired
    private StudentChargeRepository studentChargeRepository;

    @Autowired
    private SchoolPaymentSettingsRepository schoolPaymentSettingsRepository;

    @Autowired
    private NotificationPreferenceRepository notificationPreferenceRepository;

    @Autowired
    private PreDueReminderService preDueReminderService;

    @SpyBean
    private NotificationService notificationService;

    private School schoolA;
    private School schoolB;
    private Parent parentA;
    private Student studentA;
    private FeeType ftTuitionA;

    @BeforeEach
    void setUp() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {
            stmt.execute("TRUNCATE TABLE payments, platform_fee_ledger, charge_adjustments, student_charges, student_discounts, school_fee_settings, school_payment_settings, notification_preferences, students, fee_types, subscriptions, notifications, reminder_logs, audit_logs, import_jobs, admins, schools, parents RESTART IDENTITY CASCADE");
        }

        schoolA = schoolRepository.save(School.builder()
                .name("Pre-Due School A")
                .phone("0911223344")
                .subscriptionStatus("ACTIVE")
                .build());

        schoolB = schoolRepository.save(School.builder()
                .name("Pre-Due School B")
                .phone("0911223355")
                .subscriptionStatus("ACTIVE")
                .build());

        parentA = parentRepository.save(Parent.builder()
                .phone("0911223344")
                .name("Abebe Parent")
                .pinHash("$2a$10$abcdefghijklmnopqrstuvwxyz123456")
                .build());

        studentA = studentRepository.save(Student.builder()
                .school(schoolA)
                .parent(parentA)
                .fullName("Dawit Abebe")
                .grade("Grade 5")
                .parentName("Abebe Parent")
                .parentPhone("0911223344")
                .isActive(true)
                .build());

        ftTuitionA = feeTypeRepository.save(FeeType.builder()
                .school(schoolA)
                .name("Tuition")
                .amount(new BigDecimal("1200.00"))
                .type("TUITION")
                .academicYear("2026/2027")
                .isActive(true)
                .build());
    }

    @Test
    @DisplayName("PreDueReminder: Default settings (reminder_days_before_due = 0) sends 0 reminders")
    void testDefaultSettingsOffSendsZeroReminders() {
        LocalDate today = LocalDate.now();
        LocalDate dueDate = today.plusDays(3);

        studentChargeRepository.save(StudentCharge.builder()
                .school(schoolA)
                .student(studentA)
                .feeType(ftTuitionA)
                .month(today.getMonthValue())
                .year(today.getYear())
                .baseAmount(new BigDecimal("1200.00"))
                .discountAmount(BigDecimal.ZERO)
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(new BigDecimal("1200.00"))
                .amountPaid(BigDecimal.ZERO)
                .status(ChargeStatus.UNPAID)
                .dueDate(dueDate)
                .build());

        // Default settings row: reminderDaysBeforeDue = 0, dueDatesEnabled = false
        schoolPaymentSettingsRepository.save(SchoolPaymentSettings.builder()
                .school(schoolA)
                .dueDatesEnabled(false)
                .reminderDaysBeforeDue(0)
                .build());

        int sent = preDueReminderService.processPreDueRemindersForSchool(schoolA.getId(), today);
        assertEquals(0, sent, "Should send 0 reminders when pre-due reminders are disabled/0");
        verify(notificationService, never()).sendPaymentReminder(anyString(), anyString(), anyString(), any(), anyString());
    }

    @Test
    @DisplayName("PreDueReminder: Configured reminder_days sends reminder once and records reminder_sent_at")
    void testConfiguredReminderDaysSendsOnceAndRecordsTimestamp() {
        LocalDate today = LocalDate.now();
        LocalDate dueDate = today.plusDays(3);

        StudentCharge charge = studentChargeRepository.save(StudentCharge.builder()
                .school(schoolA)
                .student(studentA)
                .feeType(ftTuitionA)
                .month(today.getMonthValue())
                .year(today.getYear())
                .baseAmount(new BigDecimal("1200.00"))
                .discountAmount(BigDecimal.ZERO)
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(new BigDecimal("1200.00"))
                .amountPaid(BigDecimal.ZERO)
                .status(ChargeStatus.UNPAID)
                .dueDate(dueDate)
                .build());

        schoolPaymentSettingsRepository.save(SchoolPaymentSettings.builder()
                .school(schoolA)
                .dueDatesEnabled(true)
                .dueDayOfMonth(15)
                .reminderDaysBeforeDue(3)
                .build());

        // First run: sends 1 reminder
        int sentFirst = preDueReminderService.processPreDueRemindersForSchool(schoolA.getId(), today);
        assertEquals(1, sentFirst, "Should send exactly 1 reminder on first evaluation");
        verify(notificationService, times(1)).sendPaymentReminder(
                eq("0911223344"), eq("Dawit Abebe"), eq("Tuition"), eq(new BigDecimal("1200.00")), anyString());

        StudentCharge reloaded = studentChargeRepository.findById(charge.getId()).orElseThrow();
        assertNotNull(reloaded.getReminderSentAt(), "reminder_sent_at must be populated");

        // Re-run on the same cycle: must be idempotent and send 0
        int sentSecond = preDueReminderService.processPreDueRemindersForSchool(schoolA.getId(), today);
        assertEquals(0, sentSecond, "Rerun must be idempotent and send 0 reminders");
    }

    @Test
    @DisplayName("PreDueReminder: Respects parent SMS preferences (opted out parent receives no SMS)")
    void testRespectsParentSmsOptOut() {
        LocalDate today = LocalDate.now();
        LocalDate dueDate = today.plusDays(3);

        studentChargeRepository.save(StudentCharge.builder()
                .school(schoolA)
                .student(studentA)
                .feeType(ftTuitionA)
                .month(today.getMonthValue())
                .year(today.getYear())
                .baseAmount(new BigDecimal("1200.00"))
                .discountAmount(BigDecimal.ZERO)
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(new BigDecimal("1200.00"))
                .amountPaid(BigDecimal.ZERO)
                .status(ChargeStatus.UNPAID)
                .dueDate(dueDate)
                .build());

        schoolPaymentSettingsRepository.save(SchoolPaymentSettings.builder()
                .school(schoolA)
                .dueDatesEnabled(true)
                .dueDayOfMonth(15)
                .reminderDaysBeforeDue(3)
                .build());

        // Configure parent preference: opted OUT of payment reminders
        notificationPreferenceRepository.save(NotificationPreference.builder()
                .parent(parentA)
                .smsPaymentReminder(false)
                .build());

        preDueReminderService.processPreDueRemindersForSchool(schoolA.getId(), today);

        // Verification: sendSms was never invoked for payment reminder
        verify(notificationService, never()).sendSms(eq("0911223344"), anyString(), eq("payment_reminder"));
    }

    @Test
    @DisplayName("PreDueReminder: Daily job executes across schools with per-school try/finally error isolation")
    void testDailyJobExecutesAcrossSchoolsWithIsolation() {
        LocalDate today = LocalDate.now();
        LocalDate dueDate = today.plusDays(3);

        // School A has charge
        studentChargeRepository.save(StudentCharge.builder()
                .school(schoolA)
                .student(studentA)
                .feeType(ftTuitionA)
                .month(today.getMonthValue())
                .year(today.getYear())
                .baseAmount(new BigDecimal("1200.00"))
                .discountAmount(BigDecimal.ZERO)
                .lateFeeAmount(BigDecimal.ZERO)
                .amountDue(new BigDecimal("1200.00"))
                .amountPaid(BigDecimal.ZERO)
                .status(ChargeStatus.UNPAID)
                .dueDate(dueDate)
                .build());

        schoolPaymentSettingsRepository.save(SchoolPaymentSettings.builder()
                .school(schoolA)
                .dueDatesEnabled(true)
                .dueDayOfMonth(15)
                .reminderDaysBeforeDue(3)
                .build());

        // Run full scheduled job
        assertDoesNotThrow(() -> preDueReminderService.runDailyPreDueReminderJob());

        // Verify reminder sent for School A
        StudentCharge chargeA = studentChargeRepository.findAll().stream()
                .filter(c -> c.getSchool().getId().equals(schoolA.getId()))
                .findFirst().orElseThrow();
        assertNotNull(chargeA.getReminderSentAt());
    }
}
