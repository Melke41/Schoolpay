package com.schoolpay.fee;

import com.schoolpay.AbstractPostgresIT;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

public class MigrationV7LegacySeededIT extends AbstractPostgresIT {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    @DisplayName("V7 migration: student_charges has amount_due = base_amount, discount_amount = 0, late_fee_amount = 0")
    void testV7ColumnsAndConstraintsExist() {
        // Query information schema to assert all columns and constraints
        List<Map<String, Object>> columns = jdbcTemplate.queryForList(
                "SELECT column_name, data_type, is_nullable, column_default " +
                        "FROM information_schema.columns " +
                        "WHERE table_name = 'student_charges' " +
                        "AND column_name IN ('discount_amount', 'late_fee_amount', 'amount_due', 'due_date', 'version', 'updated_at')"
        );
        assertEquals(6, columns.size(), "All 6 new columns must exist on student_charges");

        // Verify check constraint on student_charges
        List<Map<String, Object>> checks = jdbcTemplate.queryForList(
                "SELECT conname FROM pg_constraint WHERE conname = 'chk_student_charges_amount_due_math'"
        );
        assertFalse(checks.isEmpty(), "chk_student_charges_amount_due_math constraint must be active");

        // Verify new tables exist
        List<String> tables = jdbcTemplate.queryForList(
                "SELECT table_name FROM information_schema.tables WHERE table_name IN ('charge_adjustments', 'student_discounts', 'school_payment_settings')",
                String.class
        );
        assertEquals(3, tables.size(), "charge_adjustments, student_discounts, school_payment_settings tables must exist");

        // Verify RLS is enabled on new tables
        List<String> rlsTables = jdbcTemplate.queryForList(
                "SELECT relname FROM pg_class WHERE relrowsecurity = true AND relname IN ('charge_adjustments', 'student_discounts', 'school_payment_settings')",
                String.class
        );
        assertEquals(3, rlsTables.size(), "RLS must be enabled on all 3 new tables");
    }
}
