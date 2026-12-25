package com.schoolpay;

import com.schoolpay.config.TenantSessionAspect;
import com.schoolpay.model.School;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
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

    @Autowired private JdbcTemplate db;
    @Autowired private PlatformTransactionManager transactions;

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
            conn.setAutoCommit(false);
            stmt.execute("SET LOCAL ROLE schoolpay_app");

            // Configure school A context
            stmt.execute("SELECT set_config('app.current_school_id', '" + schoolAId + "', true)");
            stmt.execute("SELECT set_config('app.bypass_rls', 'off', true)");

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
            conn.rollback();
        }
    }

    @Test
    @DisplayName("RLS: Missing or null current_school_id returns NO rows (fail closed)")
    void rlsRestrictedRole_noTenantConfiguredReturnsZeroRows() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {

            conn.setAutoCommit(false);
            stmt.execute("SET LOCAL ROLE schoolpay_app");

            // Empty context
            stmt.execute("SELECT set_config('app.current_school_id', '', true)");
            stmt.execute("SELECT set_config('app.bypass_rls', 'off', true)");

            List<String> names = new ArrayList<>();
            try (ResultSet rs = stmt.executeQuery("SELECT full_name FROM students")) {
                while (rs.next()) {
                    names.add(rs.getString("full_name"));
                }
            }

            assertEquals(0, names.size(), "RLS fail-closed policy must return 0 rows when tenant context is unset");

            conn.rollback();
        }
    }

    @Test
    void schoolRoleAlwaysRequiresMatchingSchoolAndResetsOnCommit() {
        var tx=new TransactionTemplate(transactions);
        tx.executeWithoutResult(status -> {
            TenantSessionAspect.restrict(db,schoolAId);
            db.queryForObject("select set_config('app.bypass_rls','on',true)",String.class);
            assertEquals(List.of("Alice A"),db.queryForList("select full_name from students",String.class));
            assertEquals(List.of(schoolAId),db.queryForList("select id from schools",Long.class));
            assertEquals(0,db.update("update students set grade='Grade 3' where school_id=?",schoolBId));
        });
        tx.executeWithoutResult(status -> {
            TenantSessionAspect.restrict(db,schoolBId);
            assertEquals(List.of("Bob B"),db.queryForList("select full_name from students",String.class));
            status.setRollbackOnly();
        });
        assertThrows(IllegalStateException.class,()->TenantSessionAspect.restrict(db,schoolAId));
        assertThrows(IllegalStateException.class,()->TenantSessionAspect.restrictGuardian(db,1L));
    }

    @Test
    void guardianReadRoleShowsOnlyVerifiedActiveChildrenAcrossSchools() {
        var tx=new TransactionTemplate(transactions);
        tx.executeWithoutResult(status -> {
            long parent=db.queryForObject("""
                    insert into parents(phone,name,pin_hash,created_at,updated_at)
                    values('0911998899','Test guardian','unused',now(),now()) returning id
                    """,Long.class);
            db.update("update students set parent_phone='0911998899'");
            db.update("update students set parent_id=?",parent);
            db.update("""
                    insert into students(school_id,full_name,grade,parent_name,parent_phone,created_at,updated_at)
                    values(?,'Unverified','Grade 1','Guardian','0911998899',now(),now())
                    """,schoolAId);
            db.update("""
                    insert into students(school_id,full_name,grade,parent_name,parent_phone,parent_id,is_active,created_at,updated_at)
                    values(?,'Inactive','Grade 2','Guardian','0911998899',?,false,now(),now())
                    """,schoolBId,parent);
            db.execute("set local role schoolpay_guardian");
            db.queryForObject("select set_config('app.current_guardian_id','',true)",String.class);
            assertEquals(0,db.queryForObject("select count(*) from students",Integer.class));
            TenantSessionAspect.restrictGuardian(db,parent);
            assertEquals(List.of("Alice A","Bob B"),db.queryForList("select full_name from students order by id",String.class));
            assertEquals(2,db.queryForObject("select count(*) from schools",Integer.class));
            assertEquals(List.of(parent),db.queryForList("select id from parents",Long.class));
            assertFalse(db.queryForObject("select has_table_privilege(current_user,'payments','UPDATE')",Boolean.class));
            assertFalse(db.queryForObject("select has_table_privilege(current_user,'admins','SELECT')",Boolean.class));
            status.setRollbackOnly();
        });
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

    @Test
    @DisplayName("RLS: Generic test that every table with a school_id column has RLS enabled, a policy, and grants to schoolpay_app")
    void allSchoolScopedTablesHaveRlsPolicyAndGrants() throws Exception {
        try (Connection conn = dataSource.getConnection();
             Statement stmt = conn.createStatement()) {

            // Discover all tables in schema 'public' containing a 'school_id' column
            // Exclude tenant root 'schools' and system auth tables ('admins', 'refresh_tokens')
            List<String> schoolScopedTables = new ArrayList<>();
            String findTablesSql = "SELECT c.table_name " +
                    "FROM information_schema.columns c " +
                    "JOIN information_schema.tables t ON c.table_name = t.table_name AND c.table_schema = t.table_schema " +
                    "WHERE c.table_schema = 'public' " +
                    "  AND t.table_type = 'BASE TABLE' " +
                    "  AND c.column_name = 'school_id' " +
                    "  AND c.table_name NOT IN ('schools', 'admins', 'refresh_tokens') " +
                    "ORDER BY c.table_name";

            try (ResultSet rs = stmt.executeQuery(findTablesSql)) {
                while (rs.next()) {
                    schoolScopedTables.add(rs.getString("table_name"));
                }
            }

            assertFalse(schoolScopedTables.isEmpty(), "Expected to find school-scoped tables");

            for (String tableName : schoolScopedTables) {
                // 1. Check RLS is enabled on table
                try (ResultSet rs = stmt.executeQuery(
                        "SELECT relrowsecurity FROM pg_class WHERE relname = '" + tableName + "'")) {
                    assertTrue(rs.next(), "Table " + tableName + " should exist in pg_class");
                    boolean rlsEnabled = rs.getBoolean("relrowsecurity");
                    assertTrue(rlsEnabled, "Table " + tableName + " must have Row-Level Security ENABLED");
                }

                // 2. Check at least one RLS policy exists for the table
                try (ResultSet rs = stmt.executeQuery(
                        "SELECT count(*) FROM pg_policy WHERE polrelid = '" + tableName + "'::regclass")) {
                    assertTrue(rs.next());
                    int policyCount = rs.getInt(1);
                    assertTrue(policyCount >= 1, "Table " + tableName + " must have at least one RLS policy defined");
                }

                // 3. Check exact per-table privileges, including append-only ledgers.
                try (ResultSet rs = stmt.executeQuery(
                        "SELECT " +
                                "has_table_privilege('schoolpay_app', '" + tableName + "', 'SELECT') AS can_select, " +
                                "has_table_privilege('schoolpay_app', '" + tableName + "', 'INSERT') AS can_insert, " +
                                "has_table_privilege('schoolpay_app', '" + tableName + "', 'UPDATE') AS can_update, " +
                                "has_table_privilege('schoolpay_app', '" + tableName + "', 'DELETE') AS can_delete")) {
                    assertTrue(rs.next());
                    assertTrue(rs.getBoolean("can_select"), "schoolpay_app must have SELECT on " + tableName);
                    assertEquals(!"payment_journal".equals(tableName), rs.getBoolean("can_insert"), "Unexpected INSERT grant on " + tableName);
                    boolean immutable = java.util.Set.of("collection_closes", "collection_approvals", "guardian_rechecks", "security_events", "correction_requests", "correction_decisions",
                            "collection_deposits", "payment_journal").contains(tableName);
                    assertEquals(!immutable, rs.getBoolean("can_update"), "Unexpected UPDATE grant on " + tableName);
                    assertEquals(!immutable && !"receipt_notices".equals(tableName), rs.getBoolean("can_delete"),
                            "Unexpected DELETE grant on " + tableName);
                }
            }
        }
    }
}
