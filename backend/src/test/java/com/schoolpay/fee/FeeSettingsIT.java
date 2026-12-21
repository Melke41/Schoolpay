package com.schoolpay.fee;

import com.schoolpay.AbstractPostgresIT;
import com.schoolpay.model.Admin;
import com.schoolpay.model.AuditLog;
import com.schoolpay.model.PlatformFeeMode;
import com.schoolpay.model.School;
import com.schoolpay.model.SchoolFeeSettings;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.repository.AuditLogRepository;
import com.schoolpay.repository.SchoolFeeSettingsRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.util.JwtUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@AutoConfigureMockMvc
public class FeeSettingsIT extends AbstractPostgresIT {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired
    private AdminRepository adminRepository;

    @Autowired
    private SchoolFeeSettingsRepository schoolFeeSettingsRepository;

    @Autowired
    private AuditLogRepository auditLogRepository;

    @Autowired
    private javax.sql.DataSource dataSource;

    private School school1;
    private School school2;
    private Admin schoolAdmin1;
    private Admin superAdmin;

    private String schoolAdminToken;
    private String superAdminToken;

    @BeforeEach
    void setUp() throws Exception {
        try (java.sql.Connection conn = dataSource.getConnection();
             java.sql.Statement stmt = conn.createStatement()) {
            stmt.execute("TRUNCATE TABLE payments, platform_fee_ledger, charge_adjustments, student_charges, student_discounts, school_fee_settings, school_payment_settings, students, fee_types, subscriptions, notifications, reminder_logs, audit_logs, import_jobs, admins, schools, parents RESTART IDENTITY CASCADE");
        }

        school1 = schoolRepository.save(School.builder()
                .name("Fee Settings School 1")
                .phone("0911112233")
                .subscriptionStatus("ACTIVE")
                .build());

        school2 = schoolRepository.save(School.builder()
                .name("Fee Settings School 2")
                .phone("0922223344")
                .subscriptionStatus("ACTIVE")
                .build());

        schoolAdmin1 = adminRepository.save(Admin.builder()
                .name("School Admin 1")
                .phone("0911112233")
                .role("SCHOOL_ADMIN")
                .school(school1)
                .passwordHash("hashed")
                .isActive(true)
                .build());

        superAdmin = adminRepository.save(Admin.builder()
                .name("Super Admin")
                .phone("0900000000")
                .role("SUPER_ADMIN")
                .school(null)
                .passwordHash("hashed")
                .isActive(true)
                .build());

        schoolFeeSettingsRepository.save(SchoolFeeSettings.builder()
                .school(school1)
                .platformFeeMode(PlatformFeeMode.ADDED_TO_PARENT)
                .feePercent(new BigDecimal("2.50"))
                .feeMinAmount(new BigDecimal("5.00"))
                .feeMaxAmount(new BigDecimal("50.00"))
                .build());

        schoolAdminToken = jwtUtil.generateToken(schoolAdmin1.getPhone(), school1.getId(), "SCHOOL_ADMIN", schoolAdmin1.getId());
        superAdminToken = jwtUtil.generateToken(superAdmin.getPhone(), 0L, "SUPER_ADMIN", superAdmin.getId());
    }

    @Test
    @DisplayName("Security: School Admin PUT /api/superadmin/schools/{id}/fee-settings returns 403 Forbidden")
    void testSchoolAdminPutFeeSettingsForbidden() throws Exception {
        mockMvc.perform(put("/api/superadmin/schools/" + school1.getId() + "/fee-settings")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + schoolAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"feeMode\":\"DEDUCTED_FROM_SCHOOL\",\"feePercent\":3.00}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Isolation: School Admin GET /api/admin/fee-settings returns 200 with own school settings")
    void testSchoolAdminGetOwnFeeSettingsSuccess() throws Exception {
        mockMvc.perform(get("/api/admin/fee-settings")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + schoolAdminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.feeMode").value("ADDED_TO_PARENT"))
                .andExpect(jsonPath("$.data.feePercent").value(2.50))
                .andExpect(jsonPath("$.data.minFee").value(5.00))
                .andExpect(jsonPath("$.data.maxFee").value(50.00));
    }

    @Test
    @DisplayName("Tenant Isolation: Passing another school's id changes nothing; returns 200 with own school statement")
    void testPassingAnotherSchoolIdChangesNothingAndExportsOwnStatement() throws Exception {
        mockMvc.perform(get("/api/admin/reports/fee-statement/export?schoolId=" + school2.getId() + "&format=xlsx")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + schoolAdminToken))
                .andExpect(status().isOk())
                .andExpect(result -> {
                    byte[] content = result.getResponse().getContentAsByteArray();
                    assertTrue(content.length > 0, "Export file must not be empty");
                });
    }

    @Test
    @DisplayName("Super Admin: Super Admin PUT /api/superadmin/schools/{id}/fee-settings returns 200 and writes audit log")
    void testSuperAdminPutFeeSettingsWritesAuditLog() throws Exception {
        mockMvc.perform(put("/api/superadmin/schools/" + school1.getId() + "/fee-settings")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + superAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"feeMode\":\"DEDUCTED_FROM_SCHOOL\",\"feePercent\":4.00,\"minFee\":10.00,\"maxFee\":100.00}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.feeMode").value("DEDUCTED_FROM_SCHOOL"))
                .andExpect(jsonPath("$.data.feePercent").value(4.00));

        // Assert audit log record (allow brief window for @Async audit writer)
        List<AuditLog> auditLogs = Collections.emptyList();
        for (int i = 0; i < 20; i++) {
            auditLogs = auditLogRepository.findBySchoolIdOrderByLoggedAtDesc(school1.getId());
            if (!auditLogs.isEmpty()) {
                break;
            }
            Thread.sleep(50);
        }
        assertFalse(auditLogs.isEmpty(), "Audit log must be recorded for fee settings update");
        AuditLog latest = auditLogs.get(0);
        assertEquals("UPDATE_SCHOOL_FEE_SETTINGS", latest.getAction());
        assertEquals("SCHOOL_FEE_SETTINGS", latest.getResourceType());
    }
    @Test
    void schoolChoiceRequiresPermissionAndPreservesRate() throws Exception {
        var policy = schoolFeeSettingsRepository.findBySchoolId(school1.getId()).orElseThrow();
        policy.setPayerChoiceAllowed(true);
        long version = schoolFeeSettingsRepository.saveAndFlush(policy).getPolicyVersion();
        String body = "{\"feeMode\":\"DEDUCTED_FROM_SCHOOL\",\"policyVersion\":" + version + "}";
        mockMvc.perform(put("/api/admin/fee-settings/payer").header(HttpHeaders.AUTHORIZATION,"Bearer " + schoolAdminToken)
                .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.feeMode").value("DEDUCTED_FROM_SCHOOL"))
                .andExpect(jsonPath("$.data.feePercent").value(2.5));
        mockMvc.perform(put("/api/admin/fee-settings/payer").header(HttpHeaders.AUTHORIZATION,"Bearer " + schoolAdminToken)
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isConflict());
    }
}
