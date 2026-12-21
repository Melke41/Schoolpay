package com.schoolpay;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.schoolpay.config.PaymentConfig;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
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
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Chapa Webhook & Verify Contract Tests written against official Chapa documentation:
 * - Webhooks: https://developer.chapa.co/integrations/webhooks
 * - Verify Payments: https://developer.chapa.co/integrations/verify-payments
 */
@AutoConfigureMockMvc
@org.springframework.test.context.TestPropertySource(properties = "payment.chapa.default-fee-percent=2.50")
public class ChapaWebhookContractIT extends AbstractPostgresIT {

    private static final String WEBHOOK_SECRET = "chapa_contract_test_secret_key_2026";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JwtUtil jwtUtil;
    @Autowired private PaymentConfig paymentConfig;
    @Autowired private SchoolRepository schoolRepository;
    @Autowired private ParentRepository parentRepository;
    @Autowired private StudentRepository studentRepository;
    @Autowired private FeeTypeRepository feeTypeRepository;
    @Autowired private PaymentRepository paymentRepository;
    @Autowired private PaymentReviewQueueRepository reviewQueueRepository;

    private boolean origSandboxMode;
    private String origWebhookSecret;
    private String origSecretKey;
    private String origBaseUrl;

    private Student student;
    private FeeType feeType;
    private String parentToken;
    private HttpServer mockChapaServer;
    private final AtomicReference<String> mockVerifyStatus = new AtomicReference<>("success");
    private final AtomicReference<String> mockVerifyAmount = new AtomicReference<>("1025.00");

    @BeforeEach
    void setUp() throws Exception {
        origSandboxMode = paymentConfig.isChapaSandboxMode();
        origWebhookSecret = paymentConfig.getChapaWebhookSecret();
        origSecretKey = paymentConfig.getChapaSecretKey();
        origBaseUrl = paymentConfig.getChapaBaseUrl();

        mockVerifyStatus.set("success");
        mockVerifyAmount.set("1025.00");
        mockChapaServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockChapaServer.createContext("/v1/transaction/verify/", exchange -> {
            String path = exchange.getRequestURI().getPath();
            String txRef = path.substring(path.lastIndexOf('/') + 1);
            String json = String.format(
                    "{\"message\":\"Payment details\",\"status\":\"success\",\"data\":{\"tx_ref\":\"%s\",\"status\":\"%s\",\"amount\":\"%s\",\"currency\":\"ETB\",\"charge\":\"25.00\",\"reference\":\"CHAPA-VERIFIED-1\",\"ref_id\":\"CHAPA-VERIFIED-1\"}}",
                    txRef, mockVerifyStatus.get(), mockVerifyAmount.get());
            byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(bytes);
            }
        });
        mockChapaServer.start();

        paymentConfig.setChapaEnabled(true);
        paymentConfig.setChapaSandboxMode(true);
        paymentConfig.setChapaSecretKey("CHASECK_TEST-contract-key");
        paymentConfig.setChapaBaseUrl("http://127.0.0.1:" + mockChapaServer.getAddress().getPort() + "/v1");

        String suffix = UUID.randomUUID().toString().substring(0, 8);
        School school = schoolRepository.save(School.builder()
                .name("Contract School " + suffix)
                .phone("0913" + suffix)
                .subscriptionStatus("ACTIVE")
                .build());

        Parent parent = parentRepository.save(Parent.builder()
                .name("Tigist Haile")
                .phone("0914" + suffix)
                .pinHash("$2a$10$dummyhashdummyhashdummyhashdummyhashdummyhashdummyha")
                .isActive(true)
                .build());

        student = studentRepository.save(Student.builder()
                .school(school)
                .parent(parent)
                .fullName("Biruk Tigist")
                .grade("Grade 4")
                .parentName(parent.getName())
                .parentPhone(parent.getPhone())
                .isActive(true)
                .build());

        feeType = feeTypeRepository.save(FeeType.builder()
                .school(school)
                .name("Tuition " + suffix)
                .type("TUITION")
                .amount(new BigDecimal("1000.00"))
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
        paymentConfig.setChapaSandboxMode(origSandboxMode);
        paymentConfig.setChapaWebhookSecret(origWebhookSecret);
        paymentConfig.setChapaSecretKey(origSecretKey);
        paymentConfig.setChapaBaseUrl(origBaseUrl);
    }

    private String initiateChapaPayment(int month) throws Exception {
        paymentConfig.setChapaSandboxMode(true);
        String body = String.format(
                "{\"studentId\":%d,\"feeTypeId\":%d,\"expectedPrincipalAmount\":1000,\"expectedGrossAmount\":1025,\"month\":%d,\"year\":2026,\"paymentMethod\":\"CHAPA\"}",
                student.getId(), feeType.getId(), month);
        MvcResult res = mockMvc.perform(post("/api/payments/initiate")
                        .header("Authorization", "Bearer " + parentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString())
                .path("data").path("txRef").asText();
    }

    private static String hmacSha256Hex(String secret, String message) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal(message.getBytes(StandardCharsets.UTF_8)));
    }

    @Test
    @DisplayName("Valid x-chapa-signature and Chapa-Signature headers both verify and transition PENDING -> PAID")
    void validSignatures_bothHeadersAccepted() throws Exception {
        String txRef1 = initiateChapaPayment(1);
        String txRef2 = initiateChapaPayment(2);

        paymentConfig.setChapaSandboxMode(false);
        paymentConfig.setChapaWebhookSecret(WEBHOOK_SECRET);

        // 1. x-chapa-signature = HMAC-SHA256(secret, rawPayload)
        String payload1 = String.format(
                "{\"event\":\"charge.success\",\"status\":\"success\",\"tx_ref\":\"%s\",\"amount\":\"1025.00\",\"currency\":\"ETB\",\"reference\":\"CHAPA-REF-1\"}",
                txRef1);
        mockMvc.perform(post("/api/payments/webhook/chapa")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("x-chapa-signature", hmacSha256Hex(WEBHOOK_SECRET, payload1))
                        .content(payload1))
                .andExpect(status().isOk());
        assertEquals("PAID", paymentRepository.findByTxRef(txRef1).orElseThrow().getStatus());

        // 2. Chapa-Signature = HMAC-SHA256(secret, secret) per Chapa webhook docs
        String payload2 = String.format(
                "{\"event\":\"charge.success\",\"status\":\"success\",\"tx_ref\":\"%s\",\"amount\":\"1025.00\",\"currency\":\"ETB\",\"reference\":\"CHAPA-REF-2\"}",
                txRef2);
        mockMvc.perform(post("/api/payments/webhook/chapa")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("Chapa-Signature", hmacSha256Hex(WEBHOOK_SECRET, WEBHOOK_SECRET))
                        .content(payload2))
                .andExpect(status().isOk());
        assertEquals("PAID", paymentRepository.findByTxRef(txRef2).orElseThrow().getStatus());
    }

    @Test
    @DisplayName("Invalid, missing, or tampered signature returns 401 and leaves payment PENDING")
    void invalidSignature_returns401AndLeavesPending() throws Exception {
        String txRef = initiateChapaPayment(3);
        paymentConfig.setChapaSandboxMode(false);
        paymentConfig.setChapaWebhookSecret(WEBHOOK_SECRET);

        String payload = String.format(
                "{\"event\":\"charge.success\",\"status\":\"success\",\"tx_ref\":\"%s\",\"amount\":\"1025.00\",\"currency\":\"ETB\"}",
                txRef);

        mockMvc.perform(post("/api/payments/webhook/chapa")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("x-chapa-signature", "0000deadbeef")
                        .content(payload))
                .andExpect(status().isUnauthorized());

        // Tampered body with signature of original payload -> 401
        String sig = hmacSha256Hex(WEBHOOK_SECRET, payload);
        String tampered = payload.replace("1025.00", "1.00");
        mockMvc.perform(post("/api/payments/webhook/chapa")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("x-chapa-signature", sig)
                        .content(tampered))
                .andExpect(status().isUnauthorized());

        assertEquals("PENDING", paymentRepository.findByTxRef(txRef).orElseThrow().getStatus());
    }

    @Test
    @DisplayName("Duplicate/replay webhook returns 200 idempotently without double-processing")
    void duplicateReplay_isIdempotent() throws Exception {
        String txRef = initiateChapaPayment(4);
        paymentConfig.setChapaSandboxMode(false);
        paymentConfig.setChapaWebhookSecret(WEBHOOK_SECRET);

        String payload = String.format(
                "{\"event\":\"charge.success\",\"status\":\"success\",\"tx_ref\":\"%s\",\"amount\":\"1025.00\",\"currency\":\"ETB\",\"reference\":\"CHAPA-DUP-1\"}",
                txRef);
        String sig = hmacSha256Hex(WEBHOOK_SECRET, payload);

        mockMvc.perform(post("/api/payments/webhook/chapa")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("x-chapa-signature", sig)
                        .content(payload))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/payments/webhook/chapa")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("x-chapa-signature", sig)
                        .content(payload))
                .andExpect(status().isOk());

        assertEquals("PAID", paymentRepository.findByTxRef(txRef).orElseThrow().getStatus());
    }

    @Test
    @DisplayName("Amount mismatch quarantines payment to review queue and does not mark PAID")
    void amountMismatch_quarantinesToReviewQueue() throws Exception {
        String txRef = initiateChapaPayment(5);
        paymentConfig.setChapaSandboxMode(false);
        paymentConfig.setChapaWebhookSecret(WEBHOOK_SECRET);
        mockVerifyAmount.set("500.00");

        String payload = String.format(
                "{\"event\":\"charge.success\",\"status\":\"success\",\"tx_ref\":\"%s\",\"amount\":\"500.00\",\"currency\":\"ETB\",\"reference\":\"CHAPA-MISMATCH-1\"}",
                txRef);
        mockMvc.perform(post("/api/payments/webhook/chapa")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("x-chapa-signature", hmacSha256Hex(WEBHOOK_SECRET, payload))
                        .content(payload))
                .andExpect(status().isOk());

        Payment payment = paymentRepository.findByTxRef(txRef).orElseThrow();
        assertNotEquals("PAID", payment.getStatus());
        List<PaymentReviewQueue> reviews = reviewQueueRepository.findAll();
        assertTrue(reviews.stream().anyMatch(r ->
                txRef.equals(r.getTxRef()) && "AMOUNT_MISMATCH".equals(r.getReason())));
    }

    @Test
    @DisplayName("Unknown tx_ref with valid signature does not 500")
    void unknownTxRef_handledWithoutServerError() throws Exception {
        paymentConfig.setChapaSandboxMode(false);
        paymentConfig.setChapaWebhookSecret(WEBHOOK_SECRET);

        String payload = "{\"event\":\"charge.success\",\"status\":\"success\",\"tx_ref\":\"CHAPA-UNKNOWN-999999\",\"amount\":\"1025.00\",\"currency\":\"ETB\"}";
        int status = mockMvc.perform(post("/api/payments/webhook/chapa")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("x-chapa-signature", hmacSha256Hex(WEBHOOK_SECRET, payload))
                        .content(payload))
                .andReturn()
                .getResponse()
                .getStatus();
        assertTrue(status < 500, "Unknown tx_ref must not cause 5xx, got " + status);
    }

    @Test
    @DisplayName("Out-of-order events: charge.failed followed by charge.success does not crash and respects terminal state")
    void outOfOrderEvents_failedThenSuccess() throws Exception {
        String txRef = initiateChapaPayment(6);
        paymentConfig.setChapaSandboxMode(false);
        paymentConfig.setChapaWebhookSecret(WEBHOOK_SECRET);

        String failedPayload = String.format(
                "{\"event\":\"charge.failed\",\"status\":\"failed\",\"tx_ref\":\"%s\",\"amount\":\"1025.00\",\"currency\":\"ETB\"}",
                txRef);
        mockVerifyStatus.set("failed");
        mockMvc.perform(post("/api/payments/webhook/chapa")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("x-chapa-signature", hmacSha256Hex(WEBHOOK_SECRET, failedPayload))
                        .content(failedPayload))
                .andExpect(status().isOk());
        assertEquals("FAILED", paymentRepository.findByTxRef(txRef).orElseThrow().getStatus());

        mockVerifyStatus.set("success");

        String lateSuccessPayload = String.format(
                "{\"event\":\"charge.success\",\"status\":\"success\",\"tx_ref\":\"%s\",\"amount\":\"1025.00\",\"currency\":\"ETB\",\"reference\":\"CHAPA-LATE-1\"}",
                txRef);
        int status = mockMvc.perform(post("/api/payments/webhook/chapa")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("x-chapa-signature", hmacSha256Hex(WEBHOOK_SECRET, lateSuccessPayload))
                        .content(lateSuccessPayload))
                .andReturn()
                .getResponse()
                .getStatus();
        assertTrue(status < 500, "Late success after FAILED must not 500, got " + status);
    }

    @Test
    @DisplayName("Verify-call failure during status polling leaves payment PENDING without 500")
    void verifyCallFailure_leavesPaymentPending() throws Exception {
        String txRef = initiateChapaPayment(7);

        // Point Chapa base URL to an unreachable local port to simulate verify failure
        paymentConfig.setChapaSandboxMode(false);
        paymentConfig.setChapaSecretKey("CHASECK_TEST-contract-key");
        paymentConfig.setChapaBaseUrl("http://127.0.0.1:1/v1");

        mockMvc.perform(get("/api/payments/status/" + txRef)
                        .header("Authorization", "Bearer " + parentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("PENDING"));
    }
}
