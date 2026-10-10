package com.schoolpay.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@ConfigurationProperties(prefix = "sms.africastalking")
@Data
public class SmsConfig {
    private String username = "sandbox";
    private String apiKey = "mock-api-key";
    private String senderId = "SchoolPay";
    private boolean sandboxMode = true;
}
