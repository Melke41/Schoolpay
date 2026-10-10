package com.schoolpay.service;

import com.africastalking.AfricasTalking;
import com.africastalking.SmsService;
import com.africastalking.sms.Recipient;
import com.schoolpay.config.SmsConfig;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.List;

@Service
@Slf4j
public class NotificationService {

    @Autowired
    private SmsConfig smsConfig;

    @PostConstruct
    public void init() {
        try {
            if (smsConfig.isSandboxMode()) {
                AfricasTalking.initialize(
                    "sandbox", 
                    smsConfig.getApiKey()
                );
                log.info("Africa's Talking initialized in SANDBOX mode");
            } else {
                AfricasTalking.initialize(
                    smsConfig.getUsername(),
                    smsConfig.getApiKey()
                );
                log.info("Africa's Talking initialized in PRODUCTION mode");
            }
        } catch (Exception e) {
            log.error("Failed to initialize Africa's Talking: {}", e.getMessage());
        }
    }

    public void sendPaymentConfirmation(
            String phone,
            String studentName,
            BigDecimal amount,
            String feeTypeName,
            String period,
            String txRef) {

        String message = String.format(
            "SchoolPay: ETB %.2f paid for %s (%s - %s). " +
            "Ref: %s. Thank you!",
            amount, studentName, feeTypeName, period, txRef
        );

        sendSms(phone, message, "payment_confirmation");
    }

    public void sendPaymentReminder(
            String phone,
            String studentName,
            String feeTypeName,
            BigDecimal amount,
            String period) {

        String message = String.format(
            "SchoolPay Reminder: %s has outstanding fee " +
            "of ETB %.2f for %s (%s). Pay now via SchoolPay.",
            studentName, amount, feeTypeName, period
        );

        sendSms(phone, message, "payment_reminder");
    }

    public void sendRegistrationWelcome(
            String phone,
            String parentName,
            String studentName) {

        String message = String.format(
            "Welcome to SchoolPay, %s! Your account is ready. " +
            "You can now pay fees for %s digitally. " +
            "Download SchoolPay to get started.",
            parentName, studentName
        );

        sendSms(phone, message, "registration_welcome");
    }

    public void sendOtp(String phone, String otp) {
        String message = String.format(
            "SchoolPay verification code: %s. " +
            "Valid for 10 minutes. Do not share this code.",
            otp
        );

        sendSms(phone, message, "otp");
    }

    public void sendSms(
            String phone, 
            String message, 
            String type) {
        try {
            // Format Ethiopian phone number for AT
            // 0911234567 → +251911234567
            String formattedPhone = formatPhoneNumber(phone);

            if (smsConfig.isSandboxMode()) {
                // In sandbox: log instead of actually sending
                // AT sandbox needs real API setup which costs money
                log.info("SMS [{}] SANDBOX — To: {} | Message: {}",
                    type, formattedPhone, message);
                return;
            }

            // Production: actually send via Africa's Talking
            SmsService smsService = AfricasTalking.getService(
                AfricasTalking.SERVICE_SMS);
            
            List<Recipient> recipients = (smsConfig.getSenderId() != null && !smsConfig.getSenderId().trim().isEmpty())
                ? smsService.send(message, smsConfig.getSenderId(), new String[]{formattedPhone}, true)
                : smsService.send(message, new String[]{formattedPhone}, true);

            for (Recipient recipient : recipients) {
                if ("Success".equals(recipient.status)) {
                    log.info("SMS [{}] sent to {} — messageId: {}",
                        type, formattedPhone, recipient.messageId);
                } else {
                    log.error("SMS [{}] failed to {} — status: {}",
                        type, formattedPhone, recipient.status);
                }
            }

        } catch (Exception e) {
            // Never let SMS failure break the payment flow
            log.error("SMS [{}] error for {} — {}",
                type, phone, e.getMessage());
        }
    }

    private String formatPhoneNumber(String phone) {
        if (phone == null) return "";
        // Remove spaces and dashes
        phone = phone.replaceAll("[\\s-]", "");
        // 09xx → +2519xx
        if (phone.startsWith("09")) {
            return "+251" + phone.substring(1);
        }
        // 07xx → +2517xx
        if (phone.startsWith("07")) {
            return "+251" + phone.substring(1);
        }
        // Already has country code
        if (phone.startsWith("+251")) {
            return phone;
        }
        if (phone.startsWith("251")) {
            return "+" + phone;
        }
        return phone;
    }
}
