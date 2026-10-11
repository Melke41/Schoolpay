package com.schoolpay.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@ConfigurationProperties(prefix = "payment.telebirr")
@Getter
@Setter
public class PaymentConfig {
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
}
