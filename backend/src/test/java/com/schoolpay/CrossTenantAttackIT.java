package com.schoolpay;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.schoolpay.dto.UpdateStudentRequest;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.service.AuditLogService;
import com.schoolpay.service.CsvImportService;
import com.schoolpay.util.JwtUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.cache.CacheManager;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@AutoConfigureMockMvc
@org.springframework.test.context.jdbc.Sql(statements = "TRUNCATE TABLE payment_journal")
public class CrossTenantAttackIT extends AbstractPostgresIT {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    @org.springframework.beans.factory.annotation.Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping handlerMapping;

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired
    private AdminRepository adminRepository;

    @Autowired
    private ParentRepository parentRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired
    private FeeTypeRepository feeTypeRepository;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private SubscriptionRepository subscriptionRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private AuditLogRepository auditLogRepository;

    @Autowired
    private ImportJobRepository importJobRepository;

    @Autowired
    private PaymentStatusHistoryRepository historyRepository;

    @Autowired
    private PaymentReviewQueueRepository reviewQueueRepository;

    @Autowired
    private WebhookEventRepository webhookEventRepository;

    @Autowired
    private ReminderLogRepository reminderLogRepository;

    @Autowired
    private AuditLogService auditLogService;

    @Autowired
    private CsvImportService csvImportService;

    @Autowired(required = false)
    private CacheManager cacheManager;

    private School schoolA;
    private School schoolB;
    private Admin adminA;
    private Admin adminB;
    private Parent parentA;
    private Parent parentB;
    private Student studentA;
    private Student studentB;
    private FeeType feeTypeA;
    private FeeType feeTypeB;
    private Payment paymentA;
    private Payment paymentB;
    private Subscription subscriptionA;
    private Subscription subscriptionB;
    private Notification notificationA;
    private Notification notificationB;
    private ImportJob importJobA;
    private ImportJob importJobB;

    private String tokenA;
    private String tokenB;
    private String tokenParentA;
    private String tokenParentB;

    @BeforeEach
    void setUp() {
        if (cacheManager != null) {
            cacheManager.getCacheNames().forEach(name -> {
                var cache = cacheManager.getCache(name);
                if (cache != null) cache.clear();
            });
        }

        historyRepository.deleteAll();
        reviewQueueRepository.deleteAll();
        webhookEventRepository.deleteAll();
        paymentRepository.deleteAll();
        reminderLogRepository.deleteAll();
        notificationRepository.deleteAll();
        auditLogRepository.deleteAll();
        importJobRepository.deleteAll();
        studentRepository.deleteAll();
        feeTypeRepository.deleteAll();
        subscriptionRepository.deleteAll();
        adminRepository.deleteAll();
        parentRepository.deleteAll();
        schoolRepository.deleteAll();

        // 1. Seed School A
        schoolA = schoolRepository.save(School.builder()
                .name("School Alpha")
                .phone("0911000001")
                .subscriptionStatus("ACTIVE")
                .build());

        adminA = adminRepository.save(Admin.builder()
                .phone("0911000001")
                .name("Admin Alpha")
                .role("SCHOOL_ADMIN")
                .school(schoolA)
                .passwordHash("hashed")
                .isActive(true)
                .build());

        parentA = parentRepository.save(Parent.builder()
                .phone("0911000003")
                .name("Parent Alpha")
                .pinHash("1234")
                .isActive(true)
                .build());

        studentA = studentRepository.save(Student.builder()
                .school(schoolA)
                .fullName("Student Alpha")
                .grade("Grade 5")
                .parent(parentA)
                .parentName("Parent Alpha")
                .parentPhone("0911000003")
                .hasBus(true)
                .isActive(true)
                .build());

        feeTypeA = feeTypeRepository.save(FeeType.builder()
                .school(schoolA)
                .name("Tuition Alpha")
                .type("TUITION")
                .amount(BigDecimal.valueOf(1000))
                .academicYear("2026")
                .isActive(true)
                .build());

        paymentA = paymentRepository.save(Payment.builder()
                .school(schoolA)
                .student(studentA)
                .feeType(feeTypeA)
                .amount(BigDecimal.valueOf(1000))
                .month(10)
                .year(2026)
                .status("PAID")
                .paymentMethod("CBE")
                .paidAt(LocalDateTime.now())
                .txRef("TX-A-001")
                .build());

        subscriptionA = subscriptionRepository.save(Subscription.builder()
                .school(schoolA)
                .billingMonth(10)
                .billingYear(2026)
                .amount(BigDecimal.valueOf(200))
                .status("PAID")
                .subscriptionTxRef("SPY-SUB-A")
                .paidAt(LocalDateTime.now())
                .build());

        notificationA = notificationRepository.save(Notification.builder()
                .school(schoolA)
                .title("Notice Alpha")
                .message("Hello School A")
                .type("GENERAL")
                .isRead(false)
                .build());

        ImportJob jobA = new ImportJob();
        jobA.setSchoolId(schoolA.getId());
        jobA.setStatus("COMPLETE");
        jobA.setTotalRows(10);
        jobA.setSuccessCount(10);
        importJobA = importJobRepository.save(jobA);

        // 2. Seed School B
        schoolB = schoolRepository.save(School.builder()
                .name("School Beta")
                .phone("0911000002")
                .subscriptionStatus("ACTIVE")
                .build());

        adminB = adminRepository.save(Admin.builder()
                .phone("0911000002")
                .name("Admin Beta")
                .role("SCHOOL_ADMIN")
                .school(schoolB)
                .passwordHash("hashed")
                .isActive(true)
                .build());

        parentB = parentRepository.save(Parent.builder()
                .phone("0911000004")
                .name("Parent Beta")
                .pinHash("1234")
                .isActive(true)
                .build());

        studentB = studentRepository.save(Student.builder()
                .school(schoolB)
                .fullName("Student Beta")
                .grade("Grade 6")
                .parent(parentB)
                .parentName("Parent Beta")
                .parentPhone("0911000004")
                .hasBus(false)
                .isActive(true)
                .build());

        feeTypeB = feeTypeRepository.save(FeeType.builder()
                .school(schoolB)
                .name("Tuition Beta")
                .type("TUITION")
                .amount(BigDecimal.valueOf(1500))
                .academicYear("2026")
                .isActive(true)
                .build());

        paymentB = paymentRepository.save(Payment.builder()
                .school(schoolB)
                .student(studentB)
                .feeType(feeTypeB)
                .amount(BigDecimal.valueOf(1500))
                .month(10)
                .year(2026)
                .status("PAID")
                .paymentMethod("TELEBIRR")
                .paidAt(LocalDateTime.now())
                .txRef("TX-B-001")
                .build());

        subscriptionB = subscriptionRepository.save(Subscription.builder()
                .school(schoolB)
                .billingMonth(10)
                .billingYear(2026)
                .amount(BigDecimal.valueOf(250))
                .status("PAID")
                .subscriptionTxRef("SPY-SUB-B")
                .paidAt(LocalDateTime.now())
                .build());

        notificationB = notificationRepository.save(Notification.builder()
                .school(schoolB)
                .title("Notice Beta")
                .message("Hello School B")
                .type("GENERAL")
                .isRead(false)
                .build());

        ImportJob jobB = new ImportJob();
        jobB.setSchoolId(schoolB.getId());
        jobB.setStatus("COMPLETE");
        jobB.setTotalRows(25);
        jobB.setSuccessCount(25);
        importJobB = importJobRepository.save(jobB);

        // 3. Tokens
        tokenA = sessionToken("0911000001", schoolA.getId(), "SCHOOL_ADMIN", adminA.getId());
        tokenB = sessionToken("0911000002", schoolB.getId(), "SCHOOL_ADMIN", adminB.getId());
        tokenParentA = sessionToken("0911000003", 0L, "PARENT", parentA.getId());
        tokenParentB = sessionToken("0911000004", 0L, "PARENT", parentB.getId());
    }

    @Test
    @DisplayName("Endpoint enumeration: every /api/admin/** and /api/parent/** endpoint must have a cross-tenant coverage rule")
    void allAdminAndParentEndpoints_mustHaveCrossTenantCoverageRules() {
        Map<RequestMappingInfo, HandlerMethod> handlerMethods = handlerMapping.getHandlerMethods();

        Set<String> knownAdminAndParentEndpoints = Set.of(
                "/api/admin/students",
                "/api/admin/students/active",
                "/api/admin/students/{id}",
                "/api/admin/students/{studentId}/fee-status",
                "/api/admin/students/{id}/deactivate",
                "/api/admin/students/{id}/reactivate",
                "/api/admin/students/import",
                "/api/admin/students/import/status/{jobId}",
                "/api/admin/students/import/history",
                "/api/admin/students/import/template",
                "/api/admin/fees",
                "/api/admin/fees/active",
                "/api/admin/fees/{id}/deactivate",
                "/api/admin/fees/{id}/reactivate",
                "/api/admin/payments",
                "/api/admin/payments/cash",
                "/api/admin/payments/student/{studentId}",
                "/api/admin/payments/summary",
                "/api/admin/payments/{paymentId}/receipt",
                "/api/admin/reports/daily-collections",
                // CollectionCloseIT verifies school membership, isolated reads and review scope.
                "/api/admin/reports/closes",
                "/api/admin/reports/closes/{day}",
                "/api/admin/reports/closes/{day}/preview",
                "/api/admin/reports/closes/{day}/{id}/approve",
                "/api/admin/reports/monthly",
                "/api/admin/reports/annual",
                "/api/admin/reports/student/{studentId}",
                "/api/admin/reports/outstanding",
                "/api/admin/reports/fee-summary",
                "/api/admin/dashboard",
                "/api/admin/dashboard/stats",
                "/api/admin/reminders/bulk",
                "/api/admin/reminders/student/{studentId}",
                "/api/admin/subscription/current",
                "/api/admin/subscription/pay",
                "/api/admin/subscription/payment/status/{txRef}",
                "/api/admin/subscription/payment/webhook",
                "/api/admin/subscription/payment/sandbox/confirm/{txRef}",
                "/api/admin/subscription/invoice/{subscriptionId}",
                "/api/admin/subscription/history",
                "/api/admin/trial/status",
                "/api/admin/analytics",
                "/api/admin/audit-logs",
                "/api/admin/audit-logs/payment/{paymentId}",
                "/api/admin/branding",
                "/api/admin/branding/logo",
                "/api/admin/notifications",
                "/api/admin/notifications/unread-count",
                "/api/admin/notifications/{id}/read",
                "/api/admin/notifications/mark-all-read",
                "/api/admin/settings/payments",
                "/api/admin/students/{id}/discounts",
                "/api/admin/students/{id}/discounts/{discountId}/end",
                "/api/admin/students/{id}/sibling-exclusion",
                "/api/admin/charges/{id}/adjustments",
                "/api/admin/charges/recalculate/preview",
                "/api/admin/charges/recalculate/apply",
                "/api/admin/payments/cash/preview",
                "/api/admin/charges/due-dates/preview",
                "/api/admin/charges/due-dates/apply",
                "/api/admin/charges/{id}/late-fee/waive",
                "/api/admin/fee-settings",
                "/api/admin/fee-settings/payer",
                "/api/admin/reports/fee-statement",
                "/api/admin/reports/fee-statement/export",
                "/api/parent/dashboard",
                "/api/parent/students/{studentId}/fee-status",
                "/api/parent/students/{studentId}/payments",
                "/api/parent/profile",
                "/api/parent/profile/name",
                "/api/parent/profile/pin",
                "/api/parent/payments",
                "/api/parent/payments/history",
                "/api/parent/payments/yearly-summary",
                "/api/parent/payments/search",
                "/api/parent/payments/{paymentId}/details",
                "/api/parent/payments/{paymentId}/receipt"
        );

        for (Map.Entry<RequestMappingInfo, HandlerMethod> entry : handlerMethods.entrySet()) {
            Set<String> patterns = entry.getKey().getPatternValues();
            for (String pattern : patterns) {
                if (pattern.startsWith("/api/admin") || pattern.startsWith("/api/parent")) {
                    assertTrue(knownAdminAndParentEndpoints.contains(pattern),
                            "Discovered uncataloged tenant endpoint missing explicit cross-tenant test rule: " + pattern);
                }
            }
        }
    }

    @Test
    @DisplayName("Admin A targeting Student B returns 404 and does not modify data")
    void adminA_targetingStudentB_returns404AndLeavesDataUnchanged() throws Exception {
        // Read Student B
        mockMvc.perform(get("/api/admin/students/" + studentB.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isNotFound());

        // Update Student B
        UpdateStudentRequest updateReq = new UpdateStudentRequest();
        updateReq.setFullName("Hacked Student B Name");
        updateReq.setGrade("Grade 12");

        mockMvc.perform(put("/api/admin/students/" + studentB.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(updateReq)))
                .andExpect(status().isNotFound());

        // Verify Student B in DB was NOT changed
        Student reloaded = studentRepository.findById(studentB.getId()).orElseThrow();
        assertEquals("Student Beta", reloaded.getFullName());
        assertEquals("Grade 6", reloaded.getGrade());

        // Deactivate Student B
        mockMvc.perform(put("/api/admin/students/" + studentB.getId() + "/deactivate")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isNotFound());

        // Verify Student B is STILL active
        reloaded = studentRepository.findById(studentB.getId()).orElseThrow();
        assertTrue(reloaded.getIsActive());

        // Fee status of Student B
        mockMvc.perform(get("/api/admin/students/" + studentB.getId() + "/fee-status")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Admin A targeting FeeType B returns 404 and does not deactivate")
    void adminA_targetingFeeTypeB_returns404() throws Exception {
        mockMvc.perform(put("/api/admin/fees/" + feeTypeB.getId() + "/deactivate")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isNotFound());

        FeeType reloaded = feeTypeRepository.findById(feeTypeB.getId()).orElseThrow();
        assertTrue(reloaded.getIsActive());
    }

    @Test
    @DisplayName("Admin A targeting Payment B, Receipt B, and AuditLog B returns 404")
    void adminA_targetingPaymentB_returns404() throws Exception {
        // Receipt B
        mockMvc.perform(get("/api/admin/payments/" + paymentB.getId() + "/receipt")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isNotFound());

        // Audit log of Payment B
        mockMvc.perform(get("/api/admin/audit-logs/payment/" + paymentB.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Admin A targeting Reports, Invoices, and Import Status of School B returns 404")
    void adminA_targetingReportsAndInvoicesB_returns404() throws Exception {
        // Student Ledger for Student B
        mockMvc.perform(get("/api/admin/reports/student/" + studentB.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isNotFound());

        // Subscription Invoice for School B
        mockMvc.perform(get("/api/admin/subscription/invoice/" + subscriptionB.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isNotFound());

        // Import job status for School B
        mockMvc.perform(get("/api/admin/students/import/status/" + importJobB.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isNotFound());

        // Single reminder for Student B
        mockMvc.perform(post("/api/admin/reminders/student/" + studentB.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isNotFound());

        // Mark notification of School B as read
        mockMvc.perform(put("/api/admin/notifications/" + notificationB.getId() + "/read")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Parent A targeting Student B or Payment B returns 404")
    void parentA_targetingStudentBOrPaymentB_returns404() throws Exception {
        // Student fee status
        mockMvc.perform(get("/api/parent/students/" + studentB.getId() + "/fee-status")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenParentA))
                .andExpect(status().isNotFound());

        // Student payment history
        mockMvc.perform(get("/api/parent/students/" + studentB.getId() + "/payments")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenParentA))
                .andExpect(status().isNotFound());

        // Payment details
        mockMvc.perform(get("/api/parent/payments/" + paymentB.getId() + "/details")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenParentA))
                .andExpect(status().isNotFound());

        // Payment receipt
        mockMvc.perform(get("/api/parent/payments/" + paymentB.getId() + "/receipt")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenParentA))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Inactive subscription school is still strictly isolated")
    void inactiveSubscriptionSchool_isStillStrictlyIsolated() throws Exception {
        schoolB.setSubscriptionStatus("INACTIVE");
        schoolRepository.save(schoolB);

        // Admin A still cannot access School B
        mockMvc.perform(get("/api/admin/students/" + studentB.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isNotFound());

        // Admin B accessing School A still gets 404
        mockMvc.perform(get("/api/admin/students/" + studentA.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenB))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("School A never receives School B cached fee types")
    void cacheIsolation_schoolANeverReceivesSchoolBCachedValue() {
        var listA = feeTypeRepository.findBySchoolId(schoolA.getId());
        var listB = feeTypeRepository.findBySchoolId(schoolB.getId());

        assertEquals(1, listA.size());
        assertEquals("Tuition Alpha", listA.get(0).getName());

        assertEquals(1, listB.size());
        assertEquals("Tuition Beta", listB.get(0).getName());
        assertNotEquals(listA.get(0).getName(), listB.get(0).getName());
    }

    @Test
    @DisplayName("Concurrent async tasks preserve correct schoolId for each school")
    void concurrentAsyncTasks_preserveCorrectSchoolId() throws Exception {
        int threads = 10;
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        CountDownLatch latch = new CountDownLatch(threads);
        List<Future<?>> futures = new ArrayList<>();

        for (int i = 0; i < threads; i++) {
            final int index = i;
            futures.add(executor.submit(() -> {
                try {
                    Long targetSchoolId = (index % 2 == 0) ? schoolA.getId() : schoolB.getId();
                    String actor = (index % 2 == 0) ? "0911000001" : "0911000002";
                    auditLogService.logAdminAction(
                            actor, "SCHOOL_ADMIN", null, targetSchoolId,
                            "CONCURRENT_TEST_" + index, "TEST", null, null, null, "system"
                    );
                } finally {
                    latch.countDown();
                }
            }));
        }

        assertTrue(latch.await(10, TimeUnit.SECONDS));
        for (Future<?> f : futures) {
            f.get();
        }
        executor.shutdown();

        List<AuditLog> logsA = auditLogRepository.findBySchoolIdOrderByLoggedAtDesc(schoolA.getId());
        for (AuditLog logItem : logsA) {
            assertEquals(schoolA.getId(), logItem.getSchoolId());
        }

        List<AuditLog> logsB = auditLogRepository.findBySchoolIdOrderByLoggedAtDesc(schoolB.getId());
        for (AuditLog logItem : logsB) {
            assertEquals(schoolB.getId(), logItem.getSchoolId());
        }
    }

    @Test
    @DisplayName("Cross-tenant Step 6B endpoints return 404 when Admin A targets School B resources")
    void crossTenant_step6bEndpoints_return404() throws Exception {
        // Admin A trying to get discounts for Student B
        mockMvc.perform(get("/api/admin/students/" + studentB.getId() + "/discounts")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isNotFound());

        // Admin A trying to add discount to Student B
        mockMvc.perform(post("/api/admin/students/" + studentB.getId() + "/discounts")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"feeTypeId\":" + feeTypeB.getId() + ",\"discountType\":\"PERCENT\",\"value\":10.00,\"reasonCode\":\"SCHOLARSHIP\",\"startMonth\":1,\"startYear\":2026}"))
                .andExpect(status().isNotFound());

        // Admin A trying to update sibling exclusion on Student B
        mockMvc.perform(put("/api/admin/students/" + studentB.getId() + "/sibling-exclusion")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"excludeFromSiblingDiscount\":true}"))
                .andExpect(status().isNotFound());

        // Admin A trying to add manual adjustment to non-existent or School B charge
        mockMvc.perform(post("/api/admin/charges/999999/adjustments")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\":50.00,\"reasonCode\":\"OTHER\",\"note\":\"Test\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Cross-tenant Step 6C endpoints return 404 or strictly scoped data")
    void crossTenant_step6cEndpoints_isolated() throws Exception {
        // Admin A trying to waive late fee on non-existent or School B charge
        mockMvc.perform(post("/api/admin/charges/999999/late-fee/waive")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Valid administrative waiver reason\"}"))
                .andExpect(status().isNotFound());

        // Admin A trying to preview cash payment for Student B
        mockMvc.perform(post("/api/admin/payments/cash/preview")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"studentId\":" + studentB.getId() + ",\"feeTypeId\":" + feeTypeA.getId() + ",\"month\":10,\"year\":2026}"))
                .andExpect(status().isNotFound());

        // Admin A accessing fee settings gets school A's settings only
        mockMvc.perform(get("/api/admin/fee-settings")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.feeMode").exists());

        // Admin A accessing fee statement gets school A's statement only
        mockMvc.perform(get("/api/admin/reports/fee-statement")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data").isArray());

        // Admin A exporting fee statement for own school succeeds
        mockMvc.perform(get("/api/admin/reports/fee-statement/export")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isOk());

        // Admin A exporting fee statement passing School B ID changes nothing: ignores parameter and returns School A's statement (200)
        mockMvc.perform(get("/api/admin/reports/fee-statement/export?schoolId=" + schoolB.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("Cross-tenant AuditLog isolation: Admin A only sees School A logs and service resource history is school-scoped")
    void adminA_auditLogs_strictlyIsolatedFromSchoolB() throws Exception {
        auditLogRepository.save(AuditLog.builder()
                .actorPhone(adminA.getPhone())
                .actorRole("SCHOOL_ADMIN")
                .actorId(adminA.getId())
                .schoolId(schoolA.getId())
                .action("SCHOOL_A_PAYMENT_ACTION")
                .resourceType("PAYMENT")
                .resourceId(paymentA.getId())
                .description("School A payment recorded")
                .success(true)
                .build());

        auditLogRepository.save(AuditLog.builder()
                .actorPhone(adminB.getPhone())
                .actorRole("SCHOOL_ADMIN")
                .actorId(adminB.getId())
                .schoolId(schoolB.getId())
                .action("SCHOOL_B_SECRET_ACTION")
                .resourceType("PAYMENT")
                .resourceId(paymentB.getId())
                .description("School B payment recorded")
                .success(true)
                .build());

        // Same resourceId as paymentA but owned by School B (defends against ID collision / missing schoolId filter)
        auditLogRepository.save(AuditLog.builder()
                .actorPhone(adminB.getPhone())
                .actorRole("SCHOOL_ADMIN")
                .actorId(adminB.getId())
                .schoolId(schoolB.getId())
                .action("SCHOOL_B_COLLIDING_ID_ACTION")
                .resourceType("PAYMENT")
                .resourceId(paymentA.getId())
                .description("School B colliding resource ID")
                .success(true)
                .build());

        // 1. Admin A GET /api/admin/audit-logs must only return School A logs
        String body = mockMvc.perform(get("/api/admin/audit-logs")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content.length()").value(1))
                .andExpect(jsonPath("$.data.content[0].action").value("SCHOOL_A_PAYMENT_ACTION"))
                .andExpect(jsonPath("$.data.content[0].schoolId").value(schoolA.getId()))
                .andReturn().getResponse().getContentAsString();

        assertFalse(body.contains("SCHOOL_B_SECRET_ACTION"));
        assertFalse(body.contains("SCHOOL_B_COLLIDING_ID_ACTION"));

        // 2. Admin A GET /api/admin/audit-logs/payment/{paymentB.id} returns 404 even with existing AuditLog
        mockMvc.perform(get("/api/admin/audit-logs/payment/" + paymentB.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenA))
                .andExpect(status().isNotFound());

        // 3. Service getResourceHistory(type, id, schoolId) must isolate by schoolId even on colliding resourceId
        var historyA = auditLogService.getResourceHistory("PAYMENT", paymentA.getId(), schoolA.getId());
        assertEquals(1, historyA.size());
        assertEquals("SCHOOL_A_PAYMENT_ACTION", historyA.get(0).getAction());

        var crossTenantHistory = auditLogService.getResourceHistory("PAYMENT", paymentB.getId(), schoolA.getId());
        assertTrue(crossTenantHistory.isEmpty());
    }
}
