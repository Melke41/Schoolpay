package com.schoolpay;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.schoolpay.config.PaymentConfig;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import com.schoolpay.util.JwtUtil;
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
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@AutoConfigureMockMvc
public class ChapaPaymentFlowIT extends AbstractPostgresIT {

    private static final String TEST_WEBHOOK_SECRET = "chapa_it_webhook_secret_key";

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

    private boolean origChapaSandboxMode;
    private String origChapaWebhookSecret;
    private boolean origTelebirrEnabled;
    private boolean origCbeEnabled;

    private School school;
    private Parent parent;
    private Student student;
    private FeeType feeType;
    private String parentToken;

    @BeforeEach
    void setUp() {
        origChapaSandboxMode = paymentConfig.isChapaSandboxMode();
        origChapaWebhookSecret = paymentConfig.getChapaWebhookSecret();
        origTelebirrEnabled = paymentConfig.isTelebirrEnabled();
        origCbeEnabled = paymentConfig.isCbeEnabled();

        paymentConfig.setChapaEnabled(true);
        paymentConfig.setChapaSandboxMode(true);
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
        paymentConfig.setChapaSandboxMode(origChapaSandboxMode);
        paymentConfig.setChapaWebhookSecret(origChapaWebhookSecret);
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
    @DisplayName("POST /api/payments/initiate defaults to CHAPA, stores principal+fee+gross, and rejects disabled TELEBIRR/CBE")
    void initiate_defaultsToChapaAndRejectsDisabledRails() throws Exception {
        String chapaBody = String.format(
                "{\"studentId\":%d,\"feeTypeId\":%d,\"month\":11,\"year\":2026}",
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
                "{\"studentId\":%d,\"feeTypeId\":%d,\"month\":12,\"year\":2026,\"paymentMethod\":\"TELEBIRR\"}",
                student.getId(), feeType.getId());
        mockMvc.perform(post("/api/payments/initiate")
                        .header("Authorization", "Bearer " + parentToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(telebirrBody))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("disabled")));

        String cbeBody = String.format(
                "{\"studentId\":%d,\"feeTypeId\":%d,\"month\":12,\"year\":2026,\"paymentMethod\":\"CBE\"}",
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
                "{\"studentId\":%d,\"feeTypeId\":%d,\"month\":11,\"year\":2026,\"paymentMethod\":\"CHAPA\"}",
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
                "{\"studentId\":%d,\"feeTypeId\":%d,\"month\":10,\"year\":2026,\"paymentMethod\":\"CHAPA\"}",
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
}
