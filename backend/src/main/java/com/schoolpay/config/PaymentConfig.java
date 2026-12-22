package com.schoolpay.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.web.client.RestClientCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;

@Configuration
@ConfigurationProperties(prefix = "payment.telebirr")
@Getter
@Setter
public class PaymentConfig {
    @Value("${PAYMENT_INITIATION_PAUSED:false}")
    private boolean initiationPaused;

    private String appId;
    private String appKey;
    private String shortCode;
    private String notifyUrl;    // webhook URL
    private String returnUrl;    // frontend success URL
    private String publicKey;    // Telebirr public key for signature
    private boolean sandboxMode = true; // true = mock mode

    // CBE Birr config fields
    private String cbeAppId;
    private String cbeAppKey;
    private String cbeMerchantId;
    private String cbeNotifyUrl;
    private String cbeReturnUrl;
    private boolean cbeSandboxMode = true;

    // SchoolPay's own merchant account for receiving subscriptions
    private String schoolpayMerchantPhone; // Your Telebirr number
    private String schoolpayMerchantAccount; // Your CBE account
    private String schoolpayAccountName;    // "SchoolPay Ethiopia"

    // Direct gateway rail activation flags (disabled by default while Chapa Hosted Checkout is active)
    @Value("${payment.telebirr.enabled:false}")
    private boolean telebirrEnabled = false;

    @Value("${payment.cbe.enabled:false}")
    private boolean cbeEnabled = false;

    @Value("${payment.sandbox.enabled:true}")
    private boolean sandboxEnabled = true;

    // Chapa Hosted Checkout config (https://developer.chapa.co/integrations/accept-payments)
    @Value("${payment.chapa.enabled:true}")
    private boolean chapaEnabled = true;

    @Value("${payment.chapa.secret-key:}")
    private String chapaSecretKey = "";

    @Value("${payment.chapa.webhook-secret:}")
    private String chapaWebhookSecret = "";

    @Value("${payment.chapa.base-url:https://api.chapa.co/v1}")
    private String chapaBaseUrl = "https://api.chapa.co/v1";

    @Value("${payment.chapa.callback-url:http://localhost:8080/api/payments/webhook/chapa}")
    private String chapaCallbackUrl = "http://localhost:8080/api/payments/webhook/chapa";

    @Value("${payment.chapa.return-url:http://localhost:5173/parent/payment/result}")
    private String chapaReturnUrl = "http://localhost:5173/parent/payment/result";

    @Value("${payment.chapa.subscription-callback-url:http://localhost:8080/api/admin/subscription/payment/webhook}")
    private String chapaSubscriptionCallbackUrl = "http://localhost:8080/api/admin/subscription/payment/webhook";

    @Value("${payment.chapa.subscription-return-url:http://localhost:5173/admin/subscription/payment/result}")
    private String chapaSubscriptionReturnUrl = "http://localhost:5173/admin/subscription/payment/result";

    @Value("${payment.chapa.sandbox-mode:true}")
    private boolean chapaSandboxMode = true;

    @Value("${payment.chapa.connect-timeout-ms:5000}")
    private int chapaConnectTimeoutMs = 5000;

    @Value("${payment.chapa.read-timeout-ms:15000}")
    private int chapaReadTimeoutMs = 15000;

    @Value("${payment.chapa.reconcile-min-age-minutes:15}")
    private int chapaReconcileMinAgeMinutes = 15;

    // Configurable default Chapa convenience fee (ADDED_TO_PARENT: parent pays fee on top of tuition)
    @Value("${payment.chapa.default-fee-percent:0.00}")
    private BigDecimal chapaDefaultFeePercent = new BigDecimal("0.00");

    @Value("${payment.chapa.default-fee-flat:0.00}")
    private BigDecimal chapaDefaultFeeFlat = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

    @Value("${payment.chapa.default-fee-min:0.00}")
    private BigDecimal chapaDefaultFeeMin = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

    @Value("${payment.chapa.default-fee-max:#{null}}")
    private BigDecimal chapaDefaultFeeMax;

    @Bean
    public RestClientCustomizer chapaRestClientTimeoutCustomizer() {
        return builder -> {
            SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
            factory.setConnectTimeout(Duration.ofMillis(Math.max(1000, chapaConnectTimeoutMs)));
            factory.setReadTimeout(Duration.ofMillis(Math.max(1000, chapaReadTimeoutMs)));
            builder.requestFactory(factory);
        };
    }
}
