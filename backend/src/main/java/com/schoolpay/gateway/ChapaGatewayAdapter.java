package com.schoolpay.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.schoolpay.config.PaymentConfig;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.service.ExternalCallGuard;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;

/**
 * PaymentGatewayAdapter implementation for Chapa Hosted Checkout (single platform merchant account).
 *
 * Official Chapa API references:
 * - Accept Payments / Initialize Transaction: https://developer.chapa.co/integrations/accept-payments
 *   POST https://api.chapa.co/v1/transaction/initialize
 * - Verify Payments: https://developer.chapa.co/integrations/verify-payments
 *   GET https://api.chapa.co/v1/transaction/verify/{tx_ref}
 * - Webhooks & Signature Verification: https://developer.chapa.co/integrations/webhooks
 *   Headers: x-chapa-signature (HMAC-SHA256 of payload), chapa-signature (HMAC-SHA256 of secret/payload)
 */
@Component
@Slf4j
public class ChapaGatewayAdapter implements PaymentGatewayAdapter {

    private static final String DEFAULT_BASE_URL = "https://api.chapa.co/v1";
    private static final String DEFAULT_FALLBACK_EMAIL = "payments@schoolpay.et";
    private static final int MAX_TX_REF_LENGTH = 50;
    private static final java.util.regex.Pattern TX_REF_PATTERN = java.util.regex.Pattern.compile("^[A-Za-z0-9._-]+$");

    private final PaymentConfig paymentConfig;
    private final ObjectMapper objectMapper;
    private final PaymentRepository paymentRepository;
    private final RestClient restClient;
    private final ExternalCallGuard externalCallGuard;

    @Autowired
    public ChapaGatewayAdapter(
            PaymentConfig paymentConfig,
            ObjectMapper objectMapper,
            PaymentRepository paymentRepository,
            RestClient.Builder restClientBuilder,
            @Autowired(required = false) ExternalCallGuard externalCallGuard) {
        this.paymentConfig = paymentConfig;
        this.objectMapper = objectMapper;
        this.paymentRepository = paymentRepository;
        this.restClient = buildRestClient(restClientBuilder);
        this.externalCallGuard = externalCallGuard != null ? externalCallGuard : new ExternalCallGuard();
    }

    public ChapaGatewayAdapter(
            PaymentConfig paymentConfig,
            ObjectMapper objectMapper,
            PaymentRepository paymentRepository,
            RestClient.Builder restClientBuilder) {
        this(paymentConfig, objectMapper, paymentRepository, restClientBuilder, new ExternalCallGuard());
    }

    public ChapaGatewayAdapter(
            PaymentConfig paymentConfig,
            ObjectMapper objectMapper,
            PaymentRepository paymentRepository) {
        this(paymentConfig, objectMapper, paymentRepository, defaultRestClientBuilder(), new ExternalCallGuard());
    }

    private static RestClient.Builder defaultRestClientBuilder() {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(5));
        requestFactory.setReadTimeout(Duration.ofSeconds(15));
        return RestClient.builder().requestFactory(requestFactory);
    }

    private RestClient buildRestClient(RestClient.Builder builder) {
        return builder.build();
    }

    @Override
    public String getGatewayName() {
        return "CHAPA";
    }

    @Override
    public boolean supports(String paymentMethod) {
        return paymentMethod != null && "CHAPA".equalsIgnoreCase(paymentMethod.trim());
    }

    /**
     * Initializes a Chapa Hosted Checkout session using POST /v1/transaction/initialize.
     * See: https://developer.chapa.co/integrations/accept-payments
     * Settlement model: single platform merchant account (no subaccounts payload field).
     */
    @Override
    public PaymentInitResult initiate(PaymentInitiationRequest request) {
        if (!paymentConfig.isChapaEnabled()) {
            throw new IllegalStateException("Chapa payment rail is currently disabled.");
        }
        if (request == null || request.getTxRef() == null || request.getTxRef().isBlank()) {
            throw new IllegalArgumentException("Transaction reference (txRef) is required");
        }
        String txRef = request.getTxRef().trim();
        if (txRef.length() > MAX_TX_REF_LENGTH || !TX_REF_PATTERN.matcher(txRef).matches()) {
            throw new IllegalArgumentException("Invalid txRef format or length (max 50 chars, alphanumeric/._- only)");
        }
        if (request.getAmount() == null || request.getAmount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Payment amount must be greater than zero");
        }

        BigDecimal chargeAmount = request.getAmount().setScale(2, RoundingMode.HALF_UP);
        boolean sandbox = paymentConfig.isChapaSandboxMode();

        if (sandbox) {
            String sandboxBase = resolveSandboxCheckoutBase(request);
            String checkoutUrl = String.format("%s?txRef=%s&amount=%s&method=CHAPA",
                    sandboxBase, txRef, chargeAmount.toPlainString());
            return PaymentInitResult.builder()
                    .checkoutUrl(checkoutUrl)
                    .txRef(txRef)
                    .amount(chargeAmount)
                    .currency("ETB")
                    .sandboxMode(true)
                    .build();
        }

        String secretKey = requireChapaSecretKey();
        String baseUrl = resolveBaseUrl();
        String initEndpoint = baseUrl + "/transaction/initialize";

        Map<String, Object> payload = buildInitializePayload(request, chargeAmount);

        try {
            String responseBody = externalCallGuard.execute("CHAPA", () -> restClient.post()
                    .uri(initEndpoint)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + secretKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(String.class), 2, Duration.ofMillis(300));

            JsonNode root = objectMapper.readTree(responseBody);
            String apiStatus = root.path("status").asText("");
            String checkoutUrl = root.path("data").path("checkout_url").asText("");

            if (!"success".equalsIgnoreCase(apiStatus) || checkoutUrl.isBlank()) {
                String msg = root.path("message").asText("Chapa initialization failed without checkout_url");
                throw new IllegalStateException("Chapa initialize rejected request: " + msg);
            }

            return PaymentInitResult.builder()
                    .checkoutUrl(checkoutUrl)
                    .txRef(request.getTxRef())
                    .amount(chargeAmount)
                    .currency("ETB")
                    .sandboxMode(false)
                    .build();
        } catch (ExternalCallGuard.CircuitOpenException e) {
            log.warn("Chapa initialize rejected: Circuit breaker is OPEN for txRef={}", txRef);
            throw new IllegalStateException("Chapa payment gateway is currently experiencing issues. Please try again shortly.", e);
        } catch (IllegalStateException e) {
            throw e;
        } catch (HttpClientErrorException | HttpServerErrorException e) {
            String remoteMsg = extractChapaErrorMessage(e.getResponseBodyAsString());
            log.error("Chapa initialize HTTP {} for txRef={}: {}", e.getStatusCode().value(), txRef, remoteMsg);
            throw new IllegalStateException("Chapa initialize failed (" + e.getStatusCode().value() + "): " + remoteMsg, e);
        } catch (ResourceAccessException e) {
            log.error("Chapa initialize timed out/unreachable for txRef={}: {}", txRef, e.getMessage());
            throw new IllegalStateException("Chapa payment gateway timed out or is unreachable. Please retry.", e);
        } catch (Exception e) {
            log.error("Chapa transaction initialization failed for txRef={}: {}", txRef, e.getMessage());
            throw new IllegalStateException("Failed to initialize Chapa checkout: " + e.getMessage(), e);
        }
    }

    /**
     * Verifies Chapa webhook authenticity using HMAC-SHA256.
     * See: https://developer.chapa.co/integrations/webhooks
     * - x-chapa-signature: HMAC-SHA256 of the raw event payload signed with CHAPA_WEBHOOK_SECRET.
     * - chapa-signature: HMAC-SHA256 of CHAPA_WEBHOOK_SECRET signed with CHAPA_WEBHOOK_SECRET
     *   (or HMAC-SHA256 of payload for Chapa custom webhooks).
     */
    @Override
    public boolean verifyWebhookSignature(String payload, Map<String, String> headers) {
        if (paymentConfig.isChapaSandboxMode()) {
            return true;
        }

        String webhookSecret = paymentConfig.getChapaWebhookSecret();
        if (webhookSecret == null || webhookSecret.isBlank()) {
            log.error("Chapa webhook rejected: CHAPA_WEBHOOK_SECRET is not configured while sandbox mode is disabled");
            return false;
        }

        String xChapaSig = findHeader(headers, "x-chapa-signature");
        String chapaSig = findHeader(headers, "chapa-signature");

        if ((xChapaSig == null || xChapaSig.isBlank()) && (chapaSig == null || chapaSig.isBlank())) {
            log.warn("Chapa webhook rejected: Missing x-chapa-signature and Chapa-Signature headers");
            return false;
        }

        try {
            String safePayload = payload != null ? payload : "";
            String expectedPayloadHmac = computeHmacSha256Hex(webhookSecret, safePayload);

            // If x-chapa-signature is present, it must match the payload HMAC (protects payload integrity)
            if (xChapaSig != null && !xChapaSig.isBlank()) {
                boolean payloadSigValid = constantTimeEqualsHex(expectedPayloadHmac, xChapaSig);
                if (!payloadSigValid) {
                    log.warn("Chapa webhook rejected: Invalid x-chapa-signature header");
                }
                return payloadSigValid;
            }

            // Fallback when only Chapa-Signature is supplied: HMAC(secret, secret) or HMAC(secret, payload)
            String expectedSecretHmac = computeHmacSha256Hex(webhookSecret, webhookSecret);
            boolean valid = constantTimeEqualsHex(expectedSecretHmac, chapaSig)
                    || constantTimeEqualsHex(expectedPayloadHmac, chapaSig);
            if (!valid) {
                log.warn("Chapa webhook rejected: Invalid Chapa-Signature header");
            }
            return valid;
        } catch (Exception e) {
            log.error("Error verifying Chapa webhook signature: {}", e.getMessage());
            return false;
        }
    }

    /**
     * Parses Chapa transaction webhook JSON payload.
     * See: https://developer.chapa.co/integrations/webhooks
     */
    @Override
    public GatewayWebhookResult parseWebhook(String payload, Map<String, String> headers) {
        try {
            JsonNode root = objectMapper.readTree(payload);

            String txRef = firstNonBlankText(root, "tx_ref", "txRef", "trx_ref");
            String rawStatus = firstNonBlankText(root, "status");
            String event = firstNonBlankText(root, "event");
            String status = mapChapaWebhookStatus(rawStatus, event);

            BigDecimal amount = null;
            if (root.hasNonNull("amount")) {
                String rawAmount = root.get("amount").asText().trim();
                if (!rawAmount.isEmpty()) {
                    amount = new BigDecimal(rawAmount);
                }
            }

            String reference = firstNonBlankText(root, "reference", "chapa_reference", "eventId");
            String eventId = reference != null ? reference : txRef;

            return GatewayWebhookResult.builder()
                    .txRef(txRef)
                    .status(status)
                    .amount(amount)
                    .eventId(eventId)
                    .outTradeNo(reference)
                    .rawPayload(payload)
                    .signatureValid(verifyWebhookSignature(payload, headers))
                    .gatewayName(getGatewayName())
                    .build();
        } catch (Exception e) {
            log.error("Failed to parse Chapa webhook JSON: {}", e.getMessage());
            return GatewayWebhookResult.builder()
                    .gatewayName(getGatewayName())
                    .status("FAILED")
                    .rawPayload(payload)
                    .signatureValid(false)
                    .build();
        }
    }

    /**
     * Queries transaction status using GET /v1/transaction/verify/{tx_ref}.
     * See: https://developer.chapa.co/integrations/verify-payments
     */
    @Override
    public GatewayStatusResult queryStatus(String txRef) {
        if (paymentConfig.isChapaSandboxMode()) {
            return querySandboxStatus(txRef);
        }

        String secretKey = paymentConfig.getChapaSecretKey();
        if (secretKey == null || secretKey.isBlank()) {
            log.error("Chapa verify skipped: CHAPA_SECRET_KEY is not configured while sandbox mode is disabled");
            return GatewayStatusResult.builder()
                    .txRef(txRef)
                    .status("PENDING")
                    .reachable(false)
                    .message("Chapa secret key is not configured")
                    .build();
        }

        String verifyEndpoint = resolveBaseUrl() + "/transaction/verify/" + txRef;
        try {
            String responseBody = externalCallGuard.execute("CHAPA", () -> restClient.get()
                    .uri(verifyEndpoint)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + secretKey)
                    .accept(MediaType.APPLICATION_JSON)
                    .retrieve()
                    .body(String.class), 1, Duration.ofMillis(200));

            JsonNode root = objectMapper.readTree(responseBody);
            JsonNode data = root.path("data");
            String remoteRawStatus = data.path("status").asText("");
            String mappedStatus = mapChapaVerifyStatus(remoteRawStatus);

            String verifiedTxRef = firstNonBlankText(data, "tx_ref", "txRef");
            if (verifiedTxRef == null) {
                verifiedTxRef = txRef;
            }
            String verifiedCurrency = firstNonBlankText(data, "currency");

            BigDecimal amount = parseBigDecimal(data, "amount");
            BigDecimal gatewayFee = parseBigDecimal(data, "charge");

            LocalDateTime paidAt = null;
            if ("PAID".equals(mappedStatus) && data.hasNonNull("updated_at")) {
                paidAt = parseIsoTimestamp(data.get("updated_at").asText());
            }

            String reference = firstNonBlankText(data, "ref_id", "reference");

            return GatewayStatusResult.builder()
                    .txRef(verifiedTxRef)
                    .status(mappedStatus)
                    .amount(amount)
                    .currency(verifiedCurrency)
                    .gatewayFee(gatewayFee)
                    .paidAt(paidAt)
                    .gatewayReference(reference)
                    .reachable(true)
                    .message(root.path("message").asText("Chapa verify response received"))
                    .build();
        } catch (HttpClientErrorException.NotFound e) {
            return GatewayStatusResult.builder()
                    .txRef(txRef)
                    .status("UNKNOWN")
                    .reachable(true)
                    .message("Transaction not found at Chapa")
                    .build();
        } catch (ExternalCallGuard.CircuitOpenException e) {
            log.warn("Chapa verify skipped because circuit breaker is OPEN for txRef={}", txRef);
            return GatewayStatusResult.builder()
                    .txRef(txRef)
                    .status("PENDING")
                    .reachable(false)
                    .message("Chapa verify circuit breaker is OPEN")
                    .build();
        } catch (Exception e) {
            log.warn("Chapa verify request failed for txRef={}: {}", txRef, e.getMessage());
            return GatewayStatusResult.builder()
                    .txRef(txRef)
                    .status("PENDING")
                    .reachable(false)
                    .message("Chapa verify API unreachable: " + e.getMessage())
                    .build();
        }
    }

    private GatewayStatusResult querySandboxStatus(String txRef) {
        if (txRef != null && txRef.contains("PAID-ON-GATEWAY")) {
            return GatewayStatusResult.builder()
                    .txRef(txRef)
                    .status("PAID")
                    .reachable(true)
                    .message("Simulated PAID on Chapa gateway")
                    .build();
        }
        if (txRef != null && txRef.contains("FAILED-ON-GATEWAY")) {
            return GatewayStatusResult.builder()
                    .txRef(txRef)
                    .status("FAILED")
                    .reachable(true)
                    .message("Simulated FAILED on Chapa gateway")
                    .build();
        }

        return paymentRepository.findByTxRef(txRef)
                .map(p -> GatewayStatusResult.builder()
                        .txRef(txRef)
                        .status(p.getStatus())
                        .amount(p.getGrossAmount() != null ? p.getGrossAmount() : p.getAmount())
                        .paidAt(p.getPaidAt())
                        .gatewayReference("MOCK-CHAPA-" + txRef)
                        .reachable(true)
                        .message("Chapa sandbox query status")
                        .build())
                .orElseGet(() -> GatewayStatusResult.builder()
                        .txRef(txRef)
                        .status("UNKNOWN")
                        .reachable(true)
                        .message("TxRef not found locally in Chapa sandbox")
                        .build());
    }

    private Map<String, Object> buildInitializePayload(PaymentInitiationRequest request, BigDecimal chargeAmount) {
        Map<String, Object> body = new HashMap<>();
        body.put("amount", chargeAmount.toPlainString());
        body.put("currency", "ETB");
        body.put("tx_ref", request.getTxRef());

        String email = (request.getCustomerEmail() != null && !request.getCustomerEmail().isBlank())
                ? request.getCustomerEmail().trim()
                : DEFAULT_FALLBACK_EMAIL;
        body.put("email", email);

        String firstName = (request.getCustomerFirstName() != null && !request.getCustomerFirstName().isBlank())
                ? request.getCustomerFirstName().trim()
                : "Parent";
        String lastName = (request.getCustomerLastName() != null && !request.getCustomerLastName().isBlank())
                ? request.getCustomerLastName().trim()
                : "SchoolPay";
        body.put("first_name", firstName);
        body.put("last_name", lastName);

        String normalizedPhone = normalizeEthiopianPhone(request.getCustomerPhone());
        if (normalizedPhone != null) {
            body.put("phone_number", normalizedPhone);
        }

        String callbackUrl = (request.getNotifyUrl() != null && !request.getNotifyUrl().isBlank())
                ? request.getNotifyUrl()
                : paymentConfig.getChapaCallbackUrl();
        if (callbackUrl != null && !callbackUrl.isBlank()) {
            body.put("callback_url", callbackUrl);
        }

        String baseReturnUrl = (request.getReturnUrl() != null && !request.getReturnUrl().isBlank())
                ? request.getReturnUrl()
                : paymentConfig.getChapaReturnUrl();
        if (baseReturnUrl != null && !baseReturnUrl.isBlank()) {
            String separator = baseReturnUrl.contains("?") ? "&" : "?";
            body.put("return_url", baseReturnUrl + separator + "txRef=" + request.getTxRef());
        }

        String feeDesc = request.getFeeTypeName() != null && !request.getFeeTypeName().isBlank()
                ? "Tuition " + request.getFeeTypeName()
                : "School fee payment";
        Map<String, String> customization = new HashMap<>();
        customization.put("title", "SchoolPay");
        customization.put("description", sanitizeCustomizationText(feeDesc, 50));
        body.put("customization", customization);

        // Single platform Chapa merchant account (Decision b): intentionally no subaccounts field
        return body;
    }

    private String resolveSandboxCheckoutBase(PaymentInitiationRequest request) {
        String base = (request != null && request.getReturnUrl() != null && !request.getReturnUrl().isBlank())
                ? request.getReturnUrl()
                : paymentConfig.getChapaReturnUrl();
        if (base != null && !base.isBlank()) {
            return base.replace("/result", "/sandbox");
        }
        return "/parent/payment/sandbox";
    }

    private String extractChapaErrorMessage(String responseBody) {
        if (responseBody == null || responseBody.isBlank()) {
            return "Empty error response from Chapa";
        }
        try {
            JsonNode root = objectMapper.readTree(responseBody);
            String msg = root.path("message").asText("");
            if (!msg.isBlank()) {
                return msg;
            }
        } catch (Exception ignored) {
            // Fall through to truncated raw body
        }
        return responseBody.length() > 200 ? responseBody.substring(0, 200) + "..." : responseBody;
    }

    private static BigDecimal parseBigDecimal(JsonNode node, String fieldName) {
        if (node == null || !node.hasNonNull(fieldName)) {
            return null;
        }
        String raw = node.get(fieldName).asText().trim();
        if (raw.isEmpty()) {
            return null;
        }
        try {
            return new BigDecimal(raw);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private String requireChapaSecretKey() {
        String key = paymentConfig.getChapaSecretKey();
        if (key == null || key.isBlank()) {
            throw new IllegalStateException(
                    "Chapa secret key (CHAPA_SECRET_KEY) is required when Chapa sandbox mode is disabled.");
        }
        return key.trim();
    }

    private String resolveBaseUrl() {
        String baseUrl = paymentConfig.getChapaBaseUrl();
        if (baseUrl == null || baseUrl.isBlank()) {
            return DEFAULT_BASE_URL;
        }
        return baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
    }

    private static String computeHmacSha256Hex(String secret, String message) throws Exception {
        Mac hmac = Mac.getInstance("HmacSHA256");
        SecretKeySpec secretKeySpec = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        hmac.init(secretKeySpec);
        byte[] hash = hmac.doFinal(message.getBytes(StandardCharsets.UTF_8));
        return HexFormat.of().formatHex(hash);
    }

    private static boolean constantTimeEqualsHex(String expectedHex, String providedHex) {
        if (expectedHex == null || providedHex == null) {
            return false;
        }
        return MessageDigest.isEqual(
                expectedHex.trim().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8),
                providedHex.trim().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8)
        );
    }

    private static String mapChapaWebhookStatus(String rawStatus, String event) {
        String normalized = rawStatus != null ? rawStatus.trim().toLowerCase(Locale.ROOT) : "";
        String normalizedEvent = event != null ? event.trim().toLowerCase(Locale.ROOT) : "";

        if ("success".equals(normalized) || "charge.success".equals(normalizedEvent)) {
            return "SUCCESS";
        }
        if ("failed".equals(normalized)
                || "failed/cancelled".equals(normalized)
                || "cancelled".equals(normalized)
                || "refunded".equals(normalized)
                || "reversed".equals(normalized)
                || normalizedEvent.contains("failed")
                || normalizedEvent.contains("cancelled")) {
            return "FAILED";
        }
        return "PENDING";
    }

    private static String mapChapaVerifyStatus(String rawStatus) {
        if (rawStatus == null) {
            return "PENDING";
        }
        String normalized = rawStatus.trim().toLowerCase(Locale.ROOT);
        if ("success".equals(normalized)) {
            return "PAID";
        }
        if ("failed".equals(normalized)
                || "failed/cancelled".equals(normalized)
                || "cancelled".equals(normalized)) {
            return "FAILED";
        }
        return "PENDING";
    }

    private static String normalizeEthiopianPhone(String phone) {
        if (phone == null || phone.isBlank()) {
            return null;
        }
        String digits = phone.replaceAll("[^0-9]", "");
        if (digits.startsWith("251") && digits.length() == 12) {
            digits = "0" + digits.substring(3);
        }
        if (digits.length() == 10 && (digits.startsWith("09") || digits.startsWith("07"))) {
            return digits;
        }
        return null;
    }

    private static String sanitizeCustomizationText(String input, int maxLen) {
        String cleaned = input.replaceAll("[^A-Za-z0-9\\s._-]", " ").replaceAll("\\s+", " ").trim();
        if (cleaned.isEmpty()) {
            return "School fee payment";
        }
        return cleaned.length() > maxLen ? cleaned.substring(0, maxLen).trim() : cleaned;
    }

    private static LocalDateTime parseIsoTimestamp(String value) {
        try {
            return OffsetDateTime.parse(value).toLocalDateTime();
        } catch (Exception e) {
            return LocalDateTime.now();
        }
    }

    private static String firstNonBlankText(JsonNode root, String... fieldNames) {
        for (String field : fieldNames) {
            if (root.hasNonNull(field)) {
                String value = root.get(field).asText().trim();
                if (!value.isEmpty()) {
                    return value;
                }
            }
        }
        return null;
    }

    private static String findHeader(Map<String, String> headers, String targetName) {
        if (headers == null || headers.isEmpty()) {
            return null;
        }
        for (Map.Entry<String, String> entry : headers.entrySet()) {
            if (entry.getKey() != null && entry.getKey().equalsIgnoreCase(targetName)) {
                return entry.getValue();
            }
        }
        return null;
    }
}
