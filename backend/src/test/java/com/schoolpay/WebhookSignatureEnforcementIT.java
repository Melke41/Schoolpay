package com.schoolpay;

import com.schoolpay.config.PaymentConfig;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@AutoConfigureMockMvc
public class WebhookSignatureEnforcementIT extends AbstractPostgresIT {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private PaymentConfig paymentConfig;

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired
    private FeeTypeRepository feeTypeRepository;

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private SubscriptionRepository subscriptionRepository;

    private String hmacSha256Hex(String secret, String payload) throws Exception {
        Mac hmac = Mac.getInstance("HmacSHA256");
        SecretKeySpec keySpec = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        hmac.init(keySpec);
        byte[] hash = hmac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
        return HexFormat.of().formatHex(hash);
    }

    private Payment createPendingPayment(String method) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        School school = schoolRepository.save(School.builder()
                .name("SigTest School " + suffix)
                .phone("0912" + suffix)
                .subscriptionStatus("ACTIVE")
                .build());

        Student student = studentRepository.save(Student.builder()
                .school(school)
                .fullName("SigTest Student " + suffix)
                .grade("Grade 4")
                .parentName("SigTest Parent")
                .parentPhone("0913" + suffix)
                .isActive(true)
                .build());

        FeeType feeType = feeTypeRepository.save(FeeType.builder()
                .school(school)
                .name("Tuition " + suffix)
                .type("TUITION")
                .amount(new BigDecimal("1800.00"))
                .academicYear("2026/2027")
                .isActive(true)
                .build());

        return paymentRepository.save(Payment.builder()
                .school(school)
                .student(student)
                .feeType(feeType)
                .txRef("SIG-" + method + "-" + suffix)
                .status("PENDING")
                .amount(new BigDecimal("1800.00"))
                .paymentMethod(method)
                .month(11)
                .year(2026)
                .build());
    }

    @Test
    @DisplayName("Telebirr HTTP webhook rejects missing/invalid signature with 401 and accepts valid HMAC in non-sandbox mode")
    void telebirrWebhook_enforcesSignatureInNonSandboxMode() throws Exception {
        Payment payment = createPendingPayment("TELEBIRR");
        String payload = String.format("{\"txRef\":\"%s\",\"status\":\"SUCCESS\",\"amount\":1800.00}", payment.getTxRef());

        boolean origSandbox = paymentConfig.isSandboxMode();
        String origAppKey = paymentConfig.getAppKey();
        paymentConfig.setSandboxMode(false);
        paymentConfig.setAppKey("test-telebirr-hmac-secret-key");

        try {
            // 1. Missing signature header -> 401 Unauthorized
            mockMvc.perform(post("/api/payments/webhook/telebirr")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isUnauthorized());

            // 2. Invalid signature header -> 401 Unauthorized
            mockMvc.perform(post("/api/payments/webhook/telebirr")
                            .header("X-Telebirr-Signature", "deadbeef0000")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isUnauthorized());

            Payment stillPending = paymentRepository.findById(payment.getId()).orElseThrow();
            assertEquals("PENDING", stillPending.getStatus());

            // 3. Valid HMAC-SHA256 signature -> 200 OK & transitions to PAID
            String validSig = hmacSha256Hex("test-telebirr-hmac-secret-key", payload);
            mockMvc.perform(post("/api/payments/webhook/telebirr")
                            .header("X-Telebirr-Signature", validSig)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isOk());

            Payment paid = paymentRepository.findById(payment.getId()).orElseThrow();
            assertEquals("PAID", paid.getStatus());
        } finally {
            paymentConfig.setSandboxMode(origSandbox);
            paymentConfig.setAppKey(origAppKey);
        }
    }

    @Test
    @DisplayName("CBE HTTP webhook rejects missing/invalid signature with 401 and accepts valid HMAC in non-sandbox mode")
    void cbeWebhook_enforcesSignatureInNonSandboxMode() throws Exception {
        Payment payment = createPendingPayment("CBE");
        String payload = String.format("{\"txRef\":\"%s\",\"status\":\"SUCCESS\",\"amount\":1800.00}", payment.getTxRef());

        boolean origCbeSandbox = paymentConfig.isCbeSandboxMode();
        String origCbeAppKey = paymentConfig.getCbeAppKey();
        paymentConfig.setCbeSandboxMode(false);
        paymentConfig.setCbeAppKey("test-cbe-hmac-secret-key");

        try {
            // 1. Missing signature header -> 401 Unauthorized
            mockMvc.perform(post("/api/payments/webhook/cbe")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isUnauthorized());

            // 2. Invalid signature header -> 401 Unauthorized
            mockMvc.perform(post("/api/payments/webhook/cbe")
                            .header("X-Cbe-Signature", "invalid-cbe-sig")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isUnauthorized());

            // 3. CBE sandbox confirm must return 404 when CBE sandbox is disabled
            mockMvc.perform(post("/api/payments/sandbox/confirm/cbe/" + payment.getTxRef()))
                    .andExpect(status().isNotFound());

            Payment stillPending = paymentRepository.findById(payment.getId()).orElseThrow();
            assertEquals("PENDING", stillPending.getStatus());

            // 4. Valid HMAC-SHA256 signature -> 200 OK & transitions to PAID
            String validSig = hmacSha256Hex("test-cbe-hmac-secret-key", payload);
            mockMvc.perform(post("/api/payments/webhook/cbe")
                            .header("X-Cbe-Signature", validSig)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isOk());

            Payment paid = paymentRepository.findById(payment.getId()).orElseThrow();
            assertEquals("PAID", paid.getStatus());
        } finally {
            paymentConfig.setCbeSandboxMode(origCbeSandbox);
            paymentConfig.setCbeAppKey(origCbeAppKey);
        }
    }

    @Test
    @DisplayName("Subscription HTTP webhook rejects missing/invalid signature with 401 and sandbox confirm returns 404 in non-sandbox mode")
    void subscriptionWebhook_enforcesSignatureInNonSandboxMode() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        School school = schoolRepository.save(School.builder()
                .name("SubSig School " + suffix)
                .phone("0914" + suffix)
                .subscriptionStatus("INACTIVE")
                .build());

        String txRef = "SPY-SUB-SIG-" + suffix;
        Subscription sub = subscriptionRepository.save(Subscription.builder()
                .school(school)
                .billingMonth(11)
                .billingYear(2026)
                .amount(new BigDecimal("500.00"))
                .status("PENDING")
                .subscriptionTxRef(txRef)
                .build());

        String payload = String.format("{\"txRef\":\"%s\",\"status\":\"SUCCESS\"}", txRef);

        boolean origSandbox = paymentConfig.isSandboxMode();
        String origAppKey = paymentConfig.getAppKey();
        paymentConfig.setSandboxMode(false);
        paymentConfig.setAppKey("test-sub-hmac-secret-key");

        try {
            // 1. Missing signature -> 401 Unauthorized
            mockMvc.perform(post("/api/admin/subscription/payment/webhook")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isUnauthorized());

            // 2. Invalid signature -> 401 Unauthorized
            mockMvc.perform(post("/api/admin/subscription/payment/webhook")
                            .header("X-Telebirr-Signature", "forged-signature")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isUnauthorized());

            // 3. Subscription sandbox confirm returns 404 when sandbox disabled
            mockMvc.perform(post("/api/admin/subscription/payment/sandbox/confirm/" + txRef))
                    .andExpect(status().isNotFound());

            Subscription unchanged = subscriptionRepository.findById(sub.getId()).orElseThrow();
            assertEquals("PENDING", unchanged.getStatus());
        } finally {
            paymentConfig.setSandboxMode(origSandbox);
            paymentConfig.setAppKey(origAppKey);
        }
    }
}
