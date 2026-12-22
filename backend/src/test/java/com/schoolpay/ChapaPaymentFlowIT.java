package com.schoolpay;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.schoolpay.config.PaymentConfig;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.service.ReconciliationService;
import com.schoolpay.util.JwtUtil;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.OutputStream;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@AutoConfigureMockMvc
@org.springframework.test.context.TestPropertySource(properties = "payment.chapa.default-fee-percent=2.50")
public class ChapaPaymentFlowIT extends AbstractPostgresIT {

    private static final String TEST_WEBHOOK_SECRET = "chapa_it_webhook_secret_key";

    @Autowired
    private org.springframework.jdbc.core.JdbcTemplate noticesDb;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    private PaymentConfig paymentConfig;

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired
    private ParentRepository parentRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired
    private FeeTypeRepository feeTypeRepository;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private PaymentReviewQueueRepository reviewQueueRepository;

    @Autowired
    private SubscriptionRepository subscriptionRepository;

    @Autowired
    private ReconciliationService reconciliationService;

    @Autowired
    private org.springframework.jdbc.core.JdbcTemplate jdbcTemplate;

    private boolean origChapaSandboxMode;
    private String origChapaWebhookSecret;
    private String origChapaSecretKey;
    private String origChapaBaseUrl;
    private boolean origTelebirrEnabled;
    private boolean origCbeEnabled;

    private HttpServer mockChapaServer;
    private final AtomicInteger verifyHttpStatus = new AtomicInteger(200);
    private final AtomicReference<String> verifyAmount = new AtomicReference<>("2050.00");
    private final AtomicReference<String> verifyStatus = new AtomicReference<>("success");
    private final AtomicReference<String> verifyCurrency = new AtomicReference<>("ETB");
    private final AtomicInteger verifyDelayMs = new AtomicInteger(0);

    private School school;
    private Parent parent;
    private Student student;
    private FeeType feeType;
    private String parentToken;

    @BeforeEach
    void setUp() throws Exception {
        origChapaSandboxMode = paymentConfig.isChapaSandboxMode();
        origChapaWebhookSecret = paymentConfig.getChapaWebhookSecret();
        origChapaSecretKey = paymentConfig.getChapaSecretKey();
        origChapaBaseUrl = paymentConfig.getChapaBaseUrl();
        origTelebirrEnabled = paymentConfig.isTelebirrEnabled();
        origCbeEnabled = paymentConfig.isCbeEnabled();

        mockChapaServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockChapaServer.createContext("/transaction/initialize", exchange -> {
            byte[] reqBytes = exchange.getRequestBody().readAllBytes();
            JsonNode reqJson = objectMapper.readTree(reqBytes);
            String txRef = reqJson.path("tx_ref").asText("UNKNOWN");
            String body = String.format(
                    "{\"message\":\"Hosted Link\",\"status\":\"success\",\"data\":{\"checkout_url\":\"https://checkout.chapa.co/checkout/payment/%s\"}}",
                    txRef);
            byte[] resp = body.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, resp.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(resp);
            }
        });
        mockChapaServer.createContext("/transaction/verify/", exchange -> {
            int delay = verifyDelayMs.get();
            if (delay > 0) {
                try {
                    Thread.sleep(delay);
                } catch (InterruptedException ignored) {
                }
            }
            String path = exchange.getRequestURI().getPath();
            String txRef = path.substring(path.lastIndexOf('/') + 1);
            int code = verifyHttpStatus.get();
            String body = code == 200
                    ? String.format(
                            "{\"status\":\"success\",\"message\":\"Payment verified\",\"data\":{\"tx_ref\":\"%s\",\"currency\":\"%s\",\"amount\":\"%s\",\"charge\":\"50.00\",\"status\":\"%s\",\"ref_id\":\"CHAPA-REF-%s\"}}",
                            txRef, verifyCurrency.get(), verifyAmount.get(), verifyStatus.get(), txRef)
                    : "{\"status\":\"failed\",\"message\":\"Gateway error\"}";
            byte[] resp = body.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(code, resp.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(resp);
            }
        });
        mockChapaServer.start();
        String mockBaseUrl = "http://127.0.0.1:" + mockChapaServer.getAddress().getPort();

        paymentConfig.setChapaEnabled(true);
        paymentConfig.setChapaSandboxMode(true);
        paymentConfig.setChapaBaseUrl(mockBaseUrl);
        paymentConfig.setChapaSecretKey("CHASECK_TEST-it-secret-key");
        paymentConfig.setTelebirrEnabled(false);
        paymentConfig.setCbeEnabled(false);

        String suffix = UUID.randomUUID().toString().substring(0, 8);

        school = schoolRepository.save(School.builder()
                .name("Chapa IT School " + suffix)
                .phone("0911" + suffix)
                .subscriptionStatus("ACTIVE")
                .build());

        parent = parentRepository.save(Parent.builder()
                .name("Abebe Kebede")
                .phone("0912" + suffix)
                .pinHash("$2a$10$dummyhashdummyhashdummyhashdummyhashdummyhashdummyha")
                .isActive(true)
                .build());

        student = studentRepository.save(Student.builder()
                .school(school)
                .parent(parent)
                .fullName("Dawit Abebe")
                .grade("Grade 6")
                .parentName(parent.getName())
                .parentPhone(parent.getPhone())
                .isActive(true)
                .build());

        feeType = feeTypeRepository.save(FeeType.builder()
                .school(school)
                .name("Monthly Tuition " + suffix)
                .type("TUITION")
                .amount(new BigDecimal("2000.00"))
                .academicYear("2026/2027")
                .isActive(true)
                .build());

        parentToken = jwtUtil.generateToken(parent.getPhone(), 0L, "PARENT", parent.getId());
    }

    @AfterEach
    void tearDown() {
        if (mockChapaServer != null) {
            mockChapaServer.stop(0);
        }
        paymentConfig.setChapaSandboxMode(origChapaSandboxMode);
        paymentConfig.setChapaWebhookSecret(origChapaWebhookSecret);
        paymentConfig.setChapaSecretKey(origChapaSecretKey);
        paymentConfig.setChapaBaseUrl(origChapaBaseUrl);
        paymentConfig.setTelebirrEnabled(origTelebirrEnabled);
        paymentConfig.setCbeEnabled(origCbeEnabled);
    }

    private static String hmacSha256Hex(String secret, String payload) throws Exception {
        Mac hmac = Mac.getInstance("HmacSHA256");
        hmac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(hmac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
    }

    @Test
    @DisplayName("GET /api/payments/rails and /quote return Chapa-only active rail and ADDED_TO_PARENT convenience fee")
    void railsAndQuote_returnAddedToParentBreakdown() throws Exception {
        mockMvc.perform(get("/api/payments/rails")
                        .header("Authorization", "Bearer " + parentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.chapaEnabled").value(true))
                .andExpect(jsonPath("$.data.telebirrEnabled").value(false))
                .andExpect(jsonPath("$.data.cbeEnabled").value(false))
                .andExpect(jsonPath("$.data.chapaDefaultFeePercent").value(2.5));

        mockMvc.perform(get("/api/payments/quote")
                        .header("Authorization", "Bearer " + parentToken)
                        .param("studentId", student.getId().toString())
                        .param("feeTypeId", feeType.getId().toString())
                        .param("month", "11")
                        .param("year", "2026"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.paymentMethod").value("CHAPA"))
                .andExpect(jsonPath("$.data.feeMode").value("ADDED_TO_PARENT"))
                .andExpect(jsonPath("$.data.principalAmount").value(2000.0))
                .andExpect(jsonPath("$.data.platformFeeAmount").value(50.0))
                .andExpect(jsonPath("$.data.grossAmount").value(2050.0))
                .andExpect(jsonPath("$.data.currency").value("ETB"));
    }

    @Test
    void dailyCollectionsUseAddisMidnightAndOnlyPaidRecords() throws Exception {
        var midnight = java.time.LocalDate.of(2026, 10, 1)
                .atStartOfDay(java.time.ZoneId.of("Africa/Addis_Ababa"))
                .withZoneSameInstant(java.time.ZoneId.systemDefault()).toLocalDateTime();
        for (int i = 0; i < 5; i++) {
            LocalDateTime paid = switch (i) {
                case 0 -> midnight.minusSeconds(1);
                case 1 -> midnight;
                case 2 -> midnight.plusDays(1).minusSeconds(1);
                case 3 -> midnight.plusDays(1);
                default -> null;
            };
            paymentRepository.save(Payment.builder().school(school).student(student).feeType(feeType)
                    .month(i + 1).year(2026).status(paid == null ? "PENDING" : "PAID")
                    .paymentMethod("CHAPA").paidAt(paid).txRef("SP-DAY-" + UUID.randomUUID())
                    .amount(new BigDecimal("800.00")).platformFeeAmount(new BigDecimal("20.00"))
                    .grossAmount(new BigDecimal("820.00")).build());
        }
        String token = jwtUtil.generateToken("0911000001", school.getId(), "SCHOOL_ADMIN", 1L);
        mockMvc.perform(get("/api/admin/reports/daily-collections").param("day", "2026-10-01")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].receipts").value(2))
                .andExpect(jsonPath("$.data[0].principal").value(1600.0))
                .andExpect(jsonPath("$.data[0].fees").value(40.0))
                .andExpect(jsonPath("$.data[0].gross").value(1640.0));
        assertTrue(paymentRepository.dailyCollections(-1L, midnight, midnight.plusDays(1)).isEmpty());
    }

    @Test
    void paymentHistoryFiltersBeforePaginationAndIncludesPendingOnlyOnRequest() throws Exception {
        String ref = "SP-HISTORY-" + UUID.randomUUID();
        paymentRepository.save(Payment.builder().school(school).student(student).feeType(feeType)
                .month(11).year(2026).status("PENDING").paymentMethod("CHAPA").txRef(ref)
                .amount(new BigDecimal("800.00")).build());
        for (boolean pending : new boolean[]{false, true}) {
            mockMvc.perform(get("/api/parent/payments/history")
                            .header("Authorization", "Bearer " + parentToken)
                            .param("includePending", Boolean.toString(pending))
                            .param("month", "11").param("year", "2026")
                            .param("studentId", student.getId().toString()))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.totalElements").value(pending ? 1 : 0));
        }
        mockMvc.perform(get("/api/parent/payments/history")
                        .header("Authorization", "Bearer " + parentToken)
                        .param("includePending", "true").param("month", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(0));
    }

    @Test
    void pauseRejectsNewChargesButKeepsHistoryAvailable() throws Exception {
        long before = paymentRepository.count();
        paymentConfig.setInitiationPaused(true);
        try {
            mockMvc.perform(post("/api/payments/initiate").header("Authorization", "Bearer " + parentToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""
                            {"studentId":%d,"feeTypeId":%d,"month":11,"year":2026,"expectedPrincipalAmount":2000,"expectedGrossAmount":2050}
                            """.formatted(student.getId(),feeType.getId())))
                    .andExpect(status().isServiceUnavailable());
            mockMvc.perform(get("/api/parent/payments/history").header("Authorization", "Bearer " + parentToken))
                    .andExpect(status().isOk());
            mockMvc.perform(post("/api/admin/subscription/pay")
                    .header("Authorization", "Bearer " + jwtUtil.generateToken("0911000001",school.getId(),"SCHOOL_ADMIN",1L))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""
                            {"subscriptionId":1,"paymentMethod":"CHAPA"}
                            """)).andExpect(status().isServiceUnavailable());
            assertEquals(before,paymentRepository.count());
        } finally { paymentConfig.setInitiationPaused(false); }
    }

    @Test
    void requiresCurrentConsentBeforeOpeningCheckout() throws Exception {
        String body = """
                {"studentId":%d,"feeTypeId":%d,"month":11,"year":2026%s}
                """;
        long initialCount = paymentRepository.count();
        for (String fields : java.util.List.of("",
                ",\"expectedPrincipalAmount\":2000,\"expectedGrossAmount\":2049.99",
                ",\"expectedPrincipalAmount\":1999,\"expectedGrossAmount\":2050")) {
            mockMvc.perform(post("/api/payments/initiate")
                            .header("Authorization", "Bearer " + parentToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(body.formatted(student.getId(), feeType.getId(), fields)))
                    .andExpect(fields.isEmpty() ? status().isBadRequest() : status().isConflict());
            assertEquals(initialCount, paymentRepository.count());
        }
    }

    @Test
    @DisplayName("POST /api/payments/initiate defaults to CHAPA, stores principal+fee+gross, and rejects disabled TELEBIRR/CBE")
    void initiate_defaultsToChapaAndRejectsDisabledRails() throws Exception {
        String chapaBody = String.format(
                "{\"studentId\":%d,\"feeTypeId\":%d,\"expectedPrincipalAmount\":2000,\"expectedGrossAmount\":2050,\"month\":11,\"year\":2026}",
                student.getId(), feeType.getId());

        MvcResult result = mockMvc.perform(post("/api/payments/initiate")
                        .header("Authorization", "Bearer " + parentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(chapaBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.paymentMethod").value("CHAPA"))
                .andExpect(jsonPath("$.data.amount").value(2000.0))
                .andExpect(jsonPath("$.data.platformFeeAmount").value(50.0))
                .andExpect(jsonPath("$.data.grossAmount").value(2050.0))
                .andReturn();

        JsonNode root = objectMapper.readTree(result.getResponse().getContentAsString());
        String txRef = root.path("data").path("txRef").asText();
        Payment saved = paymentRepository.findByTxRef(txRef).orElseThrow();
        assertEquals("CHAPA", saved.getPaymentMethod());
        assertEquals("PENDING", saved.getStatus());
        assertEquals(0, new BigDecimal("2000.00").compareTo(saved.getAmount()));
        assertEquals(0, new BigDecimal("50.00").compareTo(saved.getPlatformFeeAmount()));
        assertEquals(0, new BigDecimal("2050.00").compareTo(saved.getGrossAmount()));
        assertEquals("ADDED_TO_PARENT", saved.getFeeModeSnapshot());

        String telebirrBody = String.format(
                "{\"studentId\":%d,\"feeTypeId\":%d,\"expectedPrincipalAmount\":2000,\"expectedGrossAmount\":2050,\"month\":12,\"year\":2026,\"paymentMethod\":\"TELEBIRR\"}",
                student.getId(), feeType.getId());
        mockMvc.perform(post("/api/payments/initiate")
                        .header("Authorization", "Bearer " + parentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(telebirrBody))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("disabled")));

        String cbeBody = String.format(
                "{\"studentId\":%d,\"feeTypeId\":%d,\"expectedPrincipalAmount\":2000,\"expectedGrossAmount\":2050,\"month\":12,\"year\":2026,\"paymentMethod\":\"CBE\"}",
                student.getId(), feeType.getId());
        mockMvc.perform(post("/api/payments/initiate")
                        .header("Authorization", "Bearer " + parentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(cbeBody))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("disabled")));
    }

    @Test
    @DisplayName("POST /api/payments/webhook/chapa enforces signature in live mode, transitions to PAID, and is idempotent on replay")
    void webhook_enforcesSignatureTransitionsToPaidAndIsIdempotent() throws Exception {
        String initBody = String.format(
                "{\"studentId\":%d,\"feeTypeId\":%d,\"expectedPrincipalAmount\":2000,\"expectedGrossAmount\":2050,\"month\":11,\"year\":2026,\"paymentMethod\":\"CHAPA\"}",
                student.getId(), feeType.getId());

        MvcResult initRes = mockMvc.perform(post("/api/payments/initiate")
                        .header("Authorization", "Bearer " + parentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(initBody))
                .andExpect(status().isOk())
                .andReturn();

        String txRef = objectMapper.readTree(initRes.getResponse().getContentAsString())
                .path("data").path("txRef").asText();

        // Switch to live Chapa verification mode
        paymentConfig.setChapaSandboxMode(false);
        paymentConfig.setChapaWebhookSecret(TEST_WEBHOOK_SECRET);

        String payload = String.format(
                "{\"event\":\"charge.success\",\"status\":\"success\",\"tx_ref\":\"%s\",\"amount\":\"2050.00\",\"currency\":\"ETB\",\"reference\":\"CHAPA-LIVE-REF-1\"}",
                txRef);

        // Missing signature -> 401
        mockMvc.perform(post("/api/payments/webhook/chapa")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isUnauthorized());

        // Invalid signature -> 401
        mockMvc.perform(post("/api/payments/webhook/chapa")
                        .header("x-chapa-signature", "0000invalid")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isUnauthorized());

        assertEquals("PENDING", paymentRepository.findByTxRef(txRef).orElseThrow().getStatus());

        // Valid x-chapa-signature -> 200 & PAID
        String validSig = hmacSha256Hex(TEST_WEBHOOK_SECRET, payload);
        mockMvc.perform(post("/api/payments/webhook/chapa")
                        .header("x-chapa-signature", validSig)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(content().string("success"));

        Payment paid = paymentRepository.findByTxRef(txRef).orElseThrow();
        assertEquals("PAID", paid.getStatus());
        assertEquals(1, noticesDb.queryForObject("select count(*) from receipt_notices where payment_id=? and school_id=?",
                Integer.class,paid.getId(),school.getId()));

        // Duplicate replay -> idempotent 200 & remains PAID
        mockMvc.perform(post("/api/payments/webhook/chapa")
                        .header("x-chapa-signature", validSig)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(content().string("success"));

        assertEquals("PAID", paymentRepository.findByTxRef(txRef).orElseThrow().getStatus());
    }

    @Test
    @DisplayName("POST /api/payments/webhook/chapa quarantines payment when webhook amount != grossAmount")
    void webhook_amountMismatch_quarantinesToReviewQueue() throws Exception {
        String initBody = String.format(
                "{\"studentId\":%d,\"feeTypeId\":%d,\"expectedPrincipalAmount\":2000,\"expectedGrossAmount\":2050,\"month\":10,\"year\":2026,\"paymentMethod\":\"CHAPA\"}",
                student.getId(), feeType.getId());

        MvcResult initRes = mockMvc.perform(post("/api/payments/initiate")
                        .header("Authorization", "Bearer " + parentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(initBody))
                .andExpect(status().isOk())
                .andReturn();

        String txRef = objectMapper.readTree(initRes.getResponse().getContentAsString())
                .path("data").path("txRef").asText();

        paymentConfig.setChapaSandboxMode(false);
        paymentConfig.setChapaWebhookSecret(TEST_WEBHOOK_SECRET);
        verifyAmount.set("1900.00");

        // Expected grossAmount is 2050.00; send 1900.00
        String mismatchPayload = String.format(
                "{\"event\":\"charge.success\",\"status\":\"success\",\"tx_ref\":\"%s\",\"amount\":\"1900.00\",\"currency\":\"ETB\",\"reference\":\"CHAPA-MISMATCH-1\"}",
                txRef);
        String validSig = hmacSha256Hex(TEST_WEBHOOK_SECRET, mismatchPayload);

        mockMvc.perform(post("/api/payments/webhook/chapa")
                        .header("x-chapa-signature", validSig)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mismatchPayload))
                .andExpect(status().isOk());

        Payment stillPending = paymentRepository.findByTxRef(txRef).orElseThrow();
        assertEquals("PENDING", stillPending.getStatus(),
                "Payment must remain PENDING when webhook amount mismatches grossAmount");

        List<PaymentReviewQueue> reviews = reviewQueueRepository.findAll();
        assertTrue(reviews.stream().anyMatch(r ->
                        txRef.equals(r.getTxRef())
                                && "OPEN".equals(r.getStatus())
                                && "AMOUNT_MISMATCH".equals(r.getReason())),
                "Expected OPEN AMOUNT_MISMATCH entry in payment_review_queue");
    }

    @Test
    @DisplayName("POST /api/payments/webhook/chapa leaves payment PENDING when Chapa verify fails (500)")
    void webhook_verifyFailure_leavesPaymentPending() throws Exception {
        String initBody = String.format(
                "{\"studentId\":%d,\"feeTypeId\":%d,\"expectedPrincipalAmount\":2000,\"expectedGrossAmount\":2050,\"month\":9,\"year\":2026,\"paymentMethod\":\"CHAPA\"}",
                student.getId(), feeType.getId());

        MvcResult initRes = mockMvc.perform(post("/api/payments/initiate")
                        .header("Authorization", "Bearer " + parentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(initBody))
                .andExpect(status().isOk())
                .andReturn();

        String txRef = objectMapper.readTree(initRes.getResponse().getContentAsString())
                .path("data").path("txRef").asText();

        paymentConfig.setChapaSandboxMode(false);
        paymentConfig.setChapaWebhookSecret(TEST_WEBHOOK_SECRET);
        verifyHttpStatus.set(500);

        String payload = String.format(
                "{\"event\":\"charge.success\",\"status\":\"success\",\"tx_ref\":\"%s\",\"amount\":\"2050.00\",\"currency\":\"ETB\",\"reference\":\"CHAPA-FAIL-VERIFY\"}",
                txRef);
        String validSig = hmacSha256Hex(TEST_WEBHOOK_SECRET, payload);

        mockMvc.perform(post("/api/payments/webhook/chapa")
                        .header("x-chapa-signature", validSig)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk());

        assertEquals("PENDING", paymentRepository.findByTxRef(txRef).orElseThrow().getStatus());
        verifyHttpStatus.set(200);
    }

    @Test
    @DisplayName("reconcilePendingChapaPayments verifies old PENDING Chapa payment and marks PAID with gatewayFee")
    void reconcilePendingChapaPayments_resolvesPaidAndStoresFee() throws Exception {
        Payment pending = paymentRepository.save(Payment.builder()
                .student(student)
                .feeType(feeType)
                .school(school)
                .status("PENDING")
                .paymentMethod("CHAPA")
                .txRef("SP-RECON-CHAPA-" + UUID.randomUUID().toString().substring(0, 6))
                .amount(new BigDecimal("2000.00"))
                .platformFeeAmount(new BigDecimal("50.00"))
                .grossAmount(new BigDecimal("2050.00"))
                .month(8)
                .year(2026)
                .build());
        jdbcTemplate.update("UPDATE payments SET created_at = ? WHERE id = ?",
                java.sql.Timestamp.valueOf(LocalDateTime.now().minusMinutes(30)), pending.getId());

        paymentConfig.setChapaSandboxMode(false);
        paymentConfig.setChapaReconcileMinAgeMinutes(10);
        verifyAmount.set("2050.00");
        verifyStatus.set("success");

        int resolved = reconciliationService.reconcilePendingChapaPayments();
        assertTrue(resolved >= 1);

        Payment updated = paymentRepository.findByTxRef(pending.getTxRef()).orElseThrow();
        assertEquals("PAID", updated.getStatus());
        assertEquals(0, new BigDecimal("50.00").compareTo(updated.getGatewayFeeAmount()));
    }

    @Test
    @DisplayName("Subscription billing uses Chapa initialize + signed webhook + Chapa verify")
    void subscriptionBilling_usesChapaPath() throws Exception {
        Subscription sub = subscriptionRepository.save(Subscription.builder()
                .school(school)
                .billingMonth(11)
                .billingYear(2026)
                .amount(new BigDecimal("1500.00"))
                .status("PENDING")
                .build());

        String adminToken = jwtUtil.generateToken("0911000001", school.getId(), "SCHOOL_ADMIN", 1L);
        paymentConfig.setChapaSandboxMode(false);
        paymentConfig.setChapaWebhookSecret(TEST_WEBHOOK_SECRET);

        MvcResult initRes = mockMvc.perform(post("/api/admin/subscription/pay")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format("{\"subscriptionId\":%d,\"paymentMethod\":\"CHAPA\"}", sub.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paymentMethod").value("CHAPA"))
                .andExpect(jsonPath("$.data.sandboxMode").value(false))
                .andExpect(jsonPath("$.data.checkoutUrl", containsString("https://checkout.chapa.co/checkout/payment/")))
                .andReturn();

        String txRef = objectMapper.readTree(initRes.getResponse().getContentAsString())
                .path("data").path("txRef").asText();

        verifyAmount.set("1500.00");
        verifyStatus.set("success");
        String webhookPayload = String.format(
                "{\"event\":\"charge.success\",\"status\":\"success\",\"tx_ref\":\"%s\",\"amount\":\"1500.00\",\"currency\":\"ETB\"}",
                txRef);
        String sig = hmacSha256Hex(TEST_WEBHOOK_SECRET, webhookPayload);

        mockMvc.perform(post("/api/admin/subscription/payment/webhook")
                        .header("x-chapa-signature", sig)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(webhookPayload))
                .andExpect(status().isOk())
                .andExpect(content().string("success"));

        Subscription paidSub = subscriptionRepository.findById(sub.getId()).orElseThrow();
        assertEquals("PAID", paidSub.getStatus());
    }
}
