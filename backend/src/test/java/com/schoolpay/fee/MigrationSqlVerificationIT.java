package com.schoolpay.fee;

import com.schoolpay.AbstractPostgresIT;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Migration Pre-Flight and Post-Migration SQL Verification IT.
 * Executes each query required for the V2..V8 migration chain against the real embedded database.
 */
public class MigrationSqlVerificationIT extends AbstractPostgresIT {

    @Autowired
    private DataSource dataSource;

    @Test
    @DisplayName("Pre-flight read-only SQL suite executes cleanly against real column names")
    void testPreFlightQueriesExecuteCleanly() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {

            // 1. Verify flyway_schema_history state
            String q1 = "SELECT version, description, success FROM flyway_schema_history ORDER BY installed_rank";
            try (ResultSet rs = stmt.executeQuery(q1)) {
                assertTrue(rs.next(), "flyway_schema_history should contain migration records");
            }

            // 2. Charges where amount_paid > base_amount or amount_paid > amount_due
            String q2 = "SELECT count(*) AS overpaid_count " +
                        "FROM student_charges " +
                        "WHERE amount_paid > base_amount OR amount_paid > amount_due";
            try (ResultSet rs = stmt.executeQuery(q2)) {
                assertTrue(rs.next());
                assertEquals(0, rs.getInt("overpaid_count"), "No charges should have amount_paid > base_amount");
            }

            // 3. PAID payments with no charge linked
            String q3 = "SELECT count(*) AS unlinked_paid_count " +
                        "FROM payments " +
                        "WHERE status = 'PAID' AND charge_id IS NULL";
            try (ResultSet rs = stmt.executeQuery(q3)) {
                assertTrue(rs.next());
                // In clean or test DB, unlinked legacy payments is a measurable integer
                assertTrue(rs.getInt("unlinked_paid_count") >= 0);
            }

            // 4. Duplicate PENDING payments per charge
            String q4 = "SELECT charge_id, count(*) AS pending_count " +
                        "FROM payments " +
                        "WHERE status = 'PENDING' AND charge_id IS NOT NULL " +
                        "GROUP BY charge_id " +
                        "HAVING count(*) > 1";
            try (ResultSet rs = stmt.executeQuery(q4)) {
                assertFalse(rs.next(), "There must be no duplicate PENDING payments per charge");
            }

            // 5. Duplicate PAID payments per student + fee + month + year
            String q5 = "SELECT student_id, fee_type_id, payment_month, payment_year, count(*) AS paid_count " +
                        "FROM payments " +
                        "WHERE status = 'PAID' " +
                        "GROUP BY student_id, fee_type_id, payment_month, payment_year " +
                        "HAVING count(*) > 1";
            try (ResultSet rs = stmt.executeQuery(q5)) {
                // Must execute with valid syntax and no exceptions
                assertNotNull(rs);
            }

            // 6. Payments with NULL month/year or amount <= 0
            String q6 = "SELECT count(*) AS invalid_payments_count " +
                        "FROM payments " +
                        "WHERE payment_month IS NULL OR payment_year IS NULL OR amount <= 0";
            try (ResultSet rs = stmt.executeQuery(q6)) {
                assertTrue(rs.next());
                assertEquals(0, rs.getInt("invalid_payments_count"), "No payments with invalid month/year or amount <= 0");
            }
        }
    }

    @Test
    @DisplayName("Post-migration verification SQL suite executes cleanly")
    void testPostMigrationVerificationQueriesExecuteCleanly() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {

            // 1. Verify latest migration version in schema history
            String q1 = "SELECT version, description, success FROM flyway_schema_history WHERE version = '8'";
            try (ResultSet rs = stmt.executeQuery(q1)) {
                assertTrue(rs.next(), "V8 migration should be recorded in flyway_schema_history");
                assertTrue(rs.getBoolean("success"), "V8 migration must be marked success");
            }

            // 2. Verify V8 columns on school_payment_settings
            String q2 = "SELECT school_id, sibling_ordering, sibling_fee_categories, sibling_4th_plus_percent, staff_child_default_percent " +
                        "FROM school_payment_settings";
            try (ResultSet rs = stmt.executeQuery(q2)) {
                assertNotNull(rs);
            }

            // 3. Verify ledger math invariant on student_charges: amount_due = base_amount - discount_amount + late_fee_amount
            String q3 = "SELECT count(*) AS violated_invariants " +
                        "FROM student_charges " +
                        "WHERE amount_due <> (base_amount - discount_amount + late_fee_amount)";
            try (ResultSet rs = stmt.executeQuery(q3)) {
                assertTrue(rs.next());
                assertEquals(0, rs.getInt("violated_invariants"));
            }
        }
    }
}
