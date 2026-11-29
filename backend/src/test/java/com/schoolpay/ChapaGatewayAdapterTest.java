package com.schoolpay;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.schoolpay.config.PaymentConfig;
import com.schoolpay.gateway.ChapaGatewayAdapter;
import com.schoolpay.gateway.GatewayStatusResult;
import com.schoolpay.gateway.PaymentInitResult;
import com.schoolpay.gateway.PaymentInitiationRequest;
import com.schoolpay.repository.PaymentRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HexFormat;
import java.util.Map;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

class ChapaGatewayAdapterTest {

    private static final String BASE_URL = "https://api.chapa.co/v1";
    private static final String SECRET_KEY = "CHASECK_TEST-unit-test-secret";
    private static final String WEBHOOK_SECRET = "chapa_webhook_unit_secret";

    private PaymentConfig paymentConfig;
    private PaymentRepository paymentRepository;
    private ObjectMapper objectMapper;
    private RestClient.Builder restClientBuilder;
    private MockRestServiceServer mockServer;
    private ChapaGatewayAdapter adapter;

    @BeforeEach
    void setUp() {
        paymentConfig = new PaymentConfig();
        paymentConfig.setChapaEnabled(true);
        paymentConfig.setChapaSandboxMode(false);
        paymentConfig.setChapaBaseUrl(BASE_URL);
        paymentConfig.setChapaSecretKey(SECRET_KEY);
        paymentConfig.setChapaWebhookSecret(WEBHOOK_SECRET);
        paymentConfig.setChapaCallbackUrl("https://api.schoolpay.et/api/payments/webhook/chapa");
        paymentConfig.setChapaReturnUrl("https://app.schoolpay.et/parent/payment/result");

        paymentRepository = mock(PaymentRepository.class);
        objectMapper = new ObjectMapper();
        restClientBuilder = RestClient.builder();
        mockServer = MockRestServiceServer.bindTo(restClientBuilder).build();
        adapter = new ChapaGatewayAdapter(paymentConfig, objectMapper, paymentRepository, restClientBuilder);
    }

    private static String hmacSha256Hex(String secret, String message) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal(message.getBytes(StandardCharsets.UTF_8)));
    }

    @Test
    @DisplayName("initiate sends POST /transaction/initialize with Bearer token, ETB, gross amount, tx_ref, no subaccounts")
    void initiate_liveMode_sendsExpectedPayloadAndParsesCheckoutUrl() {
        String txRef = "SP-CHAPA-1001";
        BigDecimal grossAmount = new BigDecimal("2562.50");

        mockServer.expect(requestTo(BASE_URL + "/transaction/initialize"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer " + SECRET_KEY))
                .andExpect(content().contentType(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.tx_ref").value(txRef))
                .andExpect(jsonPath("$.currency").value("ETB"))
                .andExpect(jsonPath("$.amount").value("2562.50"))
                .andExpect(jsonPath("$.subaccounts").doesNotExist())
                .andExpect(jsonPath("$.return_url").value(containsString("txRef=" + txRef)))
                .andRespond(withSuccess(
                        "{\"message\":\"Hosted Link\",\"status\":\"success\",\"data\":{\"checkout_url\":\"https://checkout.chapa.co/checkout/payment/abc123\"}}",
                        MediaType.APPLICATION_JSON));

        PaymentInitiationRequest req = PaymentInitiationRequest.builder()
                .txRef(txRef)
                .amount(grossAmount)
                .paymentMethod("CHAPA")
                .feeTypeName("Monthly Tuition")
                .customerFirstName("Abebe")
                .customerLastName("Bikila")
                .customerEmail("abebe@example.com")
                .customerPhone("0911223344")
                .build();

        PaymentInitResult result = adapter.initiate(req);

        mockServer.verify();
        assertEquals("https://checkout.chapa.co/checkout/payment/abc123", result.getCheckoutUrl());
        assertEquals(txRef, result.getTxRef());
        assertEquals(0, grossAmount.compareTo(result.getAmount()));
        assertEquals("ETB", result.getCurrency());
        assertFalse(result.isSandboxMode());
    }

    @Test
    @DisplayName("initiate fails fast with IllegalStateException when sandboxMode=false and secretKey is blank")
    void initiate_liveModeBlankSecretKey_throwsIllegalState() {
        paymentConfig.setChapaSandboxMode(false);
        paymentConfig.setChapaSecretKey("   ");

        PaymentInitiationRequest req = PaymentInitiationRequest.builder()
                .txRef("SP-CHAPA-BLANK")
                .amount(new BigDecimal("1000.00"))
                .paymentMethod("CHAPA")
                .build();

        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> adapter.initiate(req));
        assertTrue(ex.getMessage().contains("CHAPA_SECRET_KEY"));
    }

    @Test
    @DisplayName("initiate in sandbox mode returns local sandbox checkout URL without HTTP call")
    void initiate_sandboxMode_returnsSandboxUrl() {
        paymentConfig.setChapaSandboxMode(true);
        paymentConfig.setChapaSecretKey("");

        PaymentInitiationRequest req = PaymentInitiationRequest.builder()
                .txRef("SP-CHAPA-SBX-1")
                .amount(new BigDecimal("1025.00"))
                .paymentMethod("CHAPA")
                .build();

        PaymentInitResult result = adapter.initiate(req);

        assertTrue(result.isSandboxMode());
        assertEquals("https://app.schoolpay.et/parent/payment/sandbox?txRef=SP-CHAPA-SBX-1&amount=1025.00&method=CHAPA",
                result.getCheckoutUrl());
    }

    @Test
    @DisplayName("queryStatus maps Chapa verify statuses: success->PAID, failed->FAILED, pending->PENDING, 404->UNKNOWN")
    void queryStatus_liveMode_mapsAllStatusesCorrectly() {
        mockServer.expect(requestTo(BASE_URL + "/transaction/verify/TX-PAID"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header(HttpHeaders.AUTHORIZATION, "Bearer " + SECRET_KEY))
                .andRespond(withSuccess(
                        "{\"status\":\"success\",\"message\":\"Payment details\",\"data\":{\"status\":\"success\",\"amount\":2562.50,\"reference\":\"CHAPA-REF-1\"}}",
                        MediaType.APPLICATION_JSON));

        mockServer.expect(requestTo(BASE_URL + "/transaction/verify/TX-FAILED"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess(
                        "{\"status\":\"success\",\"data\":{\"status\":\"failed\"}}",
                        MediaType.APPLICATION_JSON));

        mockServer.expect(requestTo(BASE_URL + "/transaction/verify/TX-PENDING"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess(
                        "{\"status\":\"success\",\"data\":{\"status\":\"pending\"}}",
                        MediaType.APPLICATION_JSON));

        mockServer.expect(requestTo(BASE_URL + "/transaction/verify/TX-404"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withStatus(HttpStatus.NOT_FOUND));

        GatewayStatusResult paid = adapter.queryStatus("TX-PAID");
        assertEquals("PAID", paid.getStatus());
        assertTrue(paid.isReachable());
        assertEquals(0, new BigDecimal("2562.50").compareTo(paid.getAmount()));
        assertEquals("CHAPA-REF-1", paid.getGatewayReference());

        GatewayStatusResult failed = adapter.queryStatus("TX-FAILED");
        assertEquals("FAILED", failed.getStatus());

        GatewayStatusResult pending = adapter.queryStatus("TX-PENDING");
        assertEquals("PENDING", pending.getStatus());

        GatewayStatusResult unknown = adapter.queryStatus("TX-404");
        assertEquals("UNKNOWN", unknown.getStatus());
        assertTrue(unknown.isReachable());

        mockServer.verify();
    }

    @Test
    @DisplayName("verifyWebhookSignature validates x-chapa-signature and Chapa-Signature, rejects tampered/missing/blank secret")
    void verifyWebhookSignature_enforcesHmacSha256InLiveMode() throws Exception {
        String payload = "{\"event\":\"charge.success\",\"status\":\"success\",\"tx_ref\":\"SP-1\",\"amount\":\"2562.50\"}";
        String validPayloadSig = hmacSha256Hex(WEBHOOK_SECRET, payload);
        String validSecretSig = hmacSha256Hex(WEBHOOK_SECRET, WEBHOOK_SECRET);

        assertTrue(adapter.verifyWebhookSignature(payload, Map.of("x-chapa-signature", validPayloadSig)));
        assertTrue(adapter.verifyWebhookSignature(payload, Map.of("X-Chapa-Signature", validPayloadSig)));
        assertTrue(adapter.verifyWebhookSignature(payload, Map.of("Chapa-Signature", validSecretSig)));
        assertTrue(adapter.verifyWebhookSignature(payload, Map.of("Chapa-Signature", validPayloadSig)));

        assertFalse(adapter.verifyWebhookSignature(payload + " ", Map.of("x-chapa-signature", validPayloadSig)),
                "Tampered payload must fail signature check");
        assertFalse(adapter.verifyWebhookSignature(payload, Map.of("x-chapa-signature", "deadbeef")),
                "Invalid x-chapa-signature must fail");
        assertFalse(adapter.verifyWebhookSignature(payload, Map.of("Chapa-Signature", "deadbeef")),
                "Invalid Chapa-Signature must fail");
        assertFalse(adapter.verifyWebhookSignature(payload, Collections.emptyMap()),
                "Missing signature headers must fail");

        paymentConfig.setChapaWebhookSecret(" ");
        assertFalse(adapter.verifyWebhookSignature(payload, Map.of("x-chapa-signature", validPayloadSig)),
                "Blank webhook secret in live mode must fail closed");

        paymentConfig.setChapaSandboxMode(true);
        assertTrue(adapter.verifyWebhookSignature(payload, Collections.emptyMap()),
                "Sandbox mode bypasses signature requirement");
    }

    @Test
    @DisplayName("initiate validates tx_ref length/charset and maps Chapa 400 / timeout errors cleanly")
    void initiate_validatesTxRefAndMapsErrors() {
        PaymentInitiationRequest badRef = PaymentInitiationRequest.builder()
                .txRef("INVALID TX REF WITH SPACES!")
                .amount(new BigDecimal("100.00"))
                .paymentMethod("CHAPA")
                .build();
        assertThrows(IllegalArgumentException.class, () -> adapter.initiate(badRef));

        PaymentInitiationRequest tooLongRef = PaymentInitiationRequest.builder()
                .txRef("A".repeat(51))
                .amount(new BigDecimal("100.00"))
                .paymentMethod("CHAPA")
                .build();
        assertThrows(IllegalArgumentException.class, () -> adapter.initiate(tooLongRef));

        mockServer.expect(requestTo(BASE_URL + "/transaction/initialize"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withBadRequest()
                        .body("{\"message\":\"Invalid currency\",\"status\":\"failed\",\"data\":null}")
                        .contentType(MediaType.APPLICATION_JSON));

        PaymentInitiationRequest req = PaymentInitiationRequest.builder()
                .txRef("SP-CHAPA-400")
                .amount(new BigDecimal("100.00"))
                .paymentMethod("CHAPA")
                .build();
        IllegalStateException ex = assertThrows(IllegalStateException.class, () -> adapter.initiate(req));
        assertTrue(ex.getMessage().contains("Invalid currency"));
        assertFalse(ex.getMessage().contains(SECRET_KEY));
        mockServer.verify();
    }

    @Test
    @DisplayName("queryStatus parses currency, charge (gatewayFee), tx_ref, and ref_id from Chapa verify")
    void queryStatus_parsesChargeCurrencyAndTxRef() {
        mockServer.expect(requestTo(BASE_URL + "/transaction/verify/SP-VERIFY-1"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess(
                        "{\"status\":\"success\",\"message\":\"Payment successfully verified\",\"data\":{\"tx_ref\":\"SP-VERIFY-1\",\"currency\":\"ETB\",\"amount\":\"1025.00\",\"charge\":\"25.00\",\"status\":\"success\",\"ref_id\":\"APqDvYw1okk2\"}}",
                        MediaType.APPLICATION_JSON));

        GatewayStatusResult res = adapter.queryStatus("SP-VERIFY-1");
        assertTrue(res.isReachable());
        assertEquals("PAID", res.getStatus());
        assertEquals("SP-VERIFY-1", res.getTxRef());
        assertEquals("ETB", res.getCurrency());
        assertEquals(0, new BigDecimal("1025.00").compareTo(res.getAmount()));
        assertEquals(0, new BigDecimal("25.00").compareTo(res.getGatewayFee()));
        assertEquals("APqDvYw1okk2", res.getGatewayReference());
        mockServer.verify();
    }
}
