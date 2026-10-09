package com.schoolpay.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;

@Service
@Slf4j
public class NotificationService {

    // This is a stub — Africa's Talking SMS will be 
    // implemented in Phase 4
    // For now: log the notification instead of sending

    public void sendPaymentConfirmation(
            String phone, 
            String studentName, 
            BigDecimal amount,
            String feeTypeName,
            String month,
            String txRef) {
        
        String message = String.format(
            "SchoolPay: Payment of ETB %.2f confirmed for %s " +
            "(%s - %s). Ref: %s",
            amount, studentName, feeTypeName, month, txRef
        );
        
        // TODO Phase 4: Send via Africa's Talking SMS API
        // For now: log it
        log.info("SMS STUB — To: {} | Message: {}", phone, message);
    }

    public void sendPaymentReminder(
            String phone,
            String studentName,
            String feeTypeName,
            BigDecimal amount,
            String month) {
        
        String message = String.format(
            "SchoolPay Reminder: %s has an outstanding fee of " +
            "ETB %.2f for %s (%s). Please pay at your " +
            "school or via SchoolPay.",
            studentName, amount, feeTypeName, month
        );
        
        log.info("SMS STUB — To: {} | Message: {}", phone, message);
    }
}
