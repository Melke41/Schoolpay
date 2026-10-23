package com.schoolpay;

import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

public class RowLevelSecurityIT extends AbstractPostgresIT {

    @Autowired
    private DataSource dataSource;

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired
    private com.schoolpay.repository.PaymentRepository paymentRepository;

    @Autowired
    private com.schoolpay.repository.AdminRepository adminRepository;

    @Autowired
    private com.schoolpay.repository.SubscriptionRepository subscriptionRepository;

    @Autowired
    private com.schoolpay.repository.NotificationRepository notificationRepository;

    private Long schoolAId;
    private Long schoolBId;

    @BeforeEach
    void setUp() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {
            stmt.execute("TRUNCATE TABLE payments, students, fee_types, subscriptions, notifications, reminder_logs, audit_logs, import_jobs, admins, schools CASCADE");
        }

        School a = schoolRepository.save(School.builder()
                .name("RLS School A")
                .phone("0911990001")
                .subscriptionStatus("ACTIVE")
                .build());
        schoolAId = a.getId();

        School b = schoolRepository.save(School.builder()
                .name("RLS School B")
                .phone("0911990002")
                .subscriptionStatus("ACTIVE")
                .build());
        schoolBId = b.getId();

        studentRepository.save(Student.builder()
                .school(a)
                .fullName("Alice A")
                .grade("Grade 1")
                .parentName("Parent A")
                .parentPhone("0911000001")
                .build());

        studentRepository.save(Student.builder()
                .school(b)
                .fullName("Bob B")
                .grade("Grade 2")
                .parentName("Parent B")
                .parentPhone("0911000002")
                .build());
    }

    @Test
    @DisplayName("RLS: Unscoped query as schoolpay_app returns ONLY current school rows")
    void rlsRestrictedRole_unscopedQueryReturnsOnlyCurrentSchoolRows() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {

            // Switch to restricted role
            stmt.execute("SET ROLE schoolpay_app");

            // Configure school A context
            stmt.execute("SELECT set_config('app.current_school_id', '" + schoolAId + "', false)");
            stmt.execute("SELECT set_config('app.bypass_rls', 'off', false)");

            // Run deliberate unscoped query (simulating developer forgetting WHERE school_id = ...)
            List<String> names = new ArrayList<>();
            try (ResultSet rs = stmt.executeQuery("SELECT full_name FROM students")) {
                while (rs.next()) {
                    names.add(rs.getString("full_name"));
                }
            }

            assertEquals(1, names.size());
            assertEquals("Alice A", names.get(0));

            // Reset role
            stmt.execute("RESET ROLE");
        }
    }

    @Test
    @DisplayName("RLS: Missing or null current_school_id returns NO rows (fail closed)")
    void rlsRestrictedRole_noTenantConfiguredReturnsZeroRows() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {

            stmt.execute("SET ROLE schoolpay_app");

            // Empty context
            stmt.execute("SELECT set_config('app.current_school_id', '', false)");
            stmt.execute("SELECT set_config('app.bypass_rls', 'off', false)");

            List<String> names = new ArrayList<>();
            try (ResultSet rs = stmt.executeQuery("SELECT full_name FROM students")) {
                while (rs.next()) {
                    names.add(rs.getString("full_name"));
                }
            }

            assertEquals(0, names.size(), "RLS fail-closed policy must return 0 rows when tenant context is unset");

            stmt.execute("RESET ROLE");
        }
    }

    @Test
    @DisplayName("RLS: Super admin or system bypass returns all tenant rows")
    void rlsRestrictedRole_bypassEnabledReturnsAllRows() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {

            stmt.execute("SET ROLE schoolpay_app");

            // Enable bypass
            stmt.execute("SELECT set_config('app.bypass_rls', 'on', false)");

            List<String> names = new ArrayList<>();
            try (ResultSet rs = stmt.executeQuery("SELECT full_name FROM students")) {
                while (rs.next()) {
                    names.add(rs.getString("full_name"));
                }
            }

            assertEquals(2, names.size(), "Super admin bypass must see rows across all schools");
            assertTrue(names.contains("Alice A"));
            assertTrue(names.contains("Bob B"));

            stmt.execute("RESET ROLE");
        }
    }

    @Test
    @DisplayName("RLS: Production table owner (postgres) connection is a no-op and bypasses RLS by default")
    void rlsPostgresRole_bypassesRlsByDefault() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {

            // As standard 'postgres' superuser/owner (without SET ROLE)
            List<String> names = new ArrayList<>();
            try (ResultSet rs = stmt.executeQuery("SELECT full_name FROM students")) {
                while (rs.next()) {
                    names.add(rs.getString("full_name"));
                }
            }

            assertEquals(2, names.size(), "Default postgres role must not be restricted (NO FORCE ROW LEVEL SECURITY)");
        }
    }
}
