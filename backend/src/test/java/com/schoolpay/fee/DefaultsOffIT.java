package com.schoolpay.fee;

import com.schoolpay.AbstractPostgresIT;
import com.schoolpay.model.School;
import com.schoolpay.model.SchoolFeeSettings;
import com.schoolpay.model.SchoolPaymentSettings;
import com.schoolpay.repository.SchoolFeeSettingsRepository;
import com.schoolpay.repository.SchoolPaymentSettingsRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.service.ChargeAdminService;
import com.schoolpay.dto.PaymentSettingsDto;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.Statement;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

public class DefaultsOffIT extends AbstractPostgresIT {

    @Autowired
    private DataSource dataSource;

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired
    private SchoolPaymentSettingsRepository schoolPaymentSettingsRepository;

    @Autowired
    private SchoolFeeSettingsRepository schoolFeeSettingsRepository;

    @Autowired
    private ChargeAdminService chargeAdminService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private School school;

    @BeforeEach
    void setUp() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {
            stmt.execute("TRUNCATE TABLE payments, platform_fee_ledger, charge_adjustments, student_charges, student_discounts, school_fee_settings, school_payment_settings, students, fee_types, subscriptions, notifications, reminder_logs, audit_logs, import_jobs, admins, schools RESTART IDENTITY CASCADE");
        }

        school = schoolRepository.save(School.builder()
                .name("Defaults Off Test School")
                .phone("0911002233")
                .subscriptionStatus("ACTIVE")
                .build());
    }

    @Test
    @DisplayName("A freshly created school_payment_settings row has every 6C feature disabled in DB defaults")
    void testFreshSchoolPaymentSettingsDatabaseDefaults() {
        // Direct SQL insert relying strictly on table DEFAULT constraints
        jdbcTemplate.update("INSERT INTO school_payment_settings (school_id) VALUES (?)", school.getId());

        Map<String, Object> row = jdbcTemplate.queryForMap(
                "SELECT due_dates_enabled, due_date_day_of_month, grace_period_days, " +
                "late_fee_enabled, early_discount_enabled, reminder_days_before_due " +
                "FROM school_payment_settings WHERE school_id = ?", school.getId());

        assertEquals(Boolean.FALSE, row.get("due_dates_enabled"), "due_dates_enabled must be false by default");
        assertNull(row.get("due_date_day_of_month"), "due_date_day_of_month must be null by default");
        assertEquals(0, ((Number) row.get("grace_period_days")).intValue(), "grace_period_days must be 0 by default");
        assertEquals(Boolean.FALSE, row.get("late_fee_enabled"), "late_fee_enabled must be false by default");
        assertEquals(Boolean.FALSE, row.get("early_discount_enabled"), "early_discount_enabled must be false by default");
        assertEquals(0, ((Number) row.get("reminder_days_before_due")).intValue(), "reminder_days_before_due must be 0 by default");
    }

    @Test
    @DisplayName("A freshly created school_fee_settings row has platform fee mode NONE in DB defaults")
    void testFreshSchoolFeeSettingsDatabaseDefaults() {
        jdbcTemplate.update("INSERT INTO school_fee_settings (school_id) VALUES (?)", school.getId());

        Map<String, Object> row = jdbcTemplate.queryForMap(
                "SELECT platform_fee_mode, fee_percent, fee_flat_amount " +
                "FROM school_fee_settings WHERE school_id = ?", school.getId());

        assertEquals("NONE", row.get("platform_fee_mode"), "platform_fee_mode must be NONE by default");
        assertEquals(0, new BigDecimal("0.00").compareTo((BigDecimal) row.get("fee_percent")));
        assertEquals(0, new BigDecimal("0.00").compareTo((BigDecimal) row.get("fee_flat_amount")));
    }

    @Test
    @DisplayName("ChargeAdminService returns all 6C flags disabled when no settings row exists yet")
    void testChargeAdminServiceDefaultsWhenNoRowExists() {
        PaymentSettingsDto dto = chargeAdminService.getPaymentSettings(school.getId());

        assertFalse(dto.getDueDatesEnabled(), "dueDatesEnabled must default to false");
        assertNull(dto.getDefaultDueDay(), "defaultDueDay must default to null");
        assertEquals(0, dto.getGracePeriodDays(), "gracePeriodDays must default to 0");
        assertFalse(dto.getLateFeeEnabled(), "lateFeeEnabled must default to false");
        assertFalse(dto.getEarlyDiscountEnabled(), "earlyDiscountEnabled must default to false");
        assertEquals(0, dto.getPreDueReminderDays(), "preDueReminderDays must default to 0");
    }

    @Test
    @DisplayName("Query and output information_schema for school_payment_settings (Item 14)")
    void printInformationSchemaColumns() {
        String sql = "SELECT column_name, data_type, column_default, is_nullable " +
                     "FROM information_schema.columns " +
                     "WHERE table_name = 'school_payment_settings' " +
                     "ORDER BY ordinal_position";

        var rows = jdbcTemplate.queryForList(sql);
        System.out.println("=== INFORMATION SCHEMA SCHOOL_PAYMENT_SETTINGS BEGIN ===");
        for (var row : rows) {
            System.out.printf("%s | %s | %s | %s%n",
                    row.get("column_name"),
                    row.get("data_type"),
                    row.get("column_default"),
                    row.get("is_nullable"));
        }
        System.out.println("=== INFORMATION SCHEMA SCHOOL_PAYMENT_SETTINGS END ===");

        // Assert due_date_day_of_month exists and due_day_of_month does not exist
        boolean hasDueDateDay = rows.stream().anyMatch(r -> "due_date_day_of_month".equals(r.get("column_name")));
        boolean hasDueDay = rows.stream().anyMatch(r -> "due_day_of_month".equals(r.get("column_name")));
        assertTrue(hasDueDateDay, "Column due_date_day_of_month must exist");
        assertFalse(hasDueDay, "Legacy column due_day_of_month must NOT exist (no duplicate)");
    }
}
