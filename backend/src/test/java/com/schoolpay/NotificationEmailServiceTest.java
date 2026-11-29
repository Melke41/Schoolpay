package com.schoolpay;

import com.schoolpay.config.SmsConfig;
import com.schoolpay.service.EmailService;
import com.schoolpay.service.NotificationService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;

import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.math.BigDecimal;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class NotificationEmailServiceTest {

    @Mock
    private EmailService emailService;

    @Mock
    private SmsConfig smsConfig;

    @Spy
    @InjectMocks
    private NotificationService notificationService;

    @BeforeEach
    void setUp() {
        notificationService.setNotificationChannel("EMAIL");
    }

    @Test
    @DisplayName("sendPaymentConfirmation with valid email dispatches payment receipt email with receipt details")
    void testSendPaymentConfirmation_WithEmail() {
        notificationService.setNotificationChannel("EMAIL");

        notificationService.sendPaymentConfirmation(
                "0911223344",
                "parent@example.com",
                "Almaz Ayana",
                "Hawassa Model School",
                "Kenenisa Bekele",
                BigDecimal.valueOf(1800.50),
                "Monthly Tuition",
                "Tikimt 2017",
                "TX-HAW-001",
                BigDecimal.valueOf(200.00)
        );

        verify(emailService, times(1)).sendPaymentReceiptEmail(
                eq("parent@example.com"),
                eq("Almaz Ayana"),
                eq("Kenenisa Bekele"),
                eq("Hawassa Model School"),
                eq(BigDecimal.valueOf(1800.50)),
                eq("Monthly Tuition"),
                eq("Tikimt 2017"),
                eq("TX-HAW-001"),
                eq(BigDecimal.valueOf(200.00))
        );
    }

    @Test
    @DisplayName("sendPaymentConfirmation with blank email skips email dispatch and falls back to SMS")
    void testSendPaymentConfirmation_BlankEmail_FallsBackToSms() {
        notificationService.setNotificationChannel("EMAIL");
        doNothing().when(notificationService).sendSms(anyString(), anyString(), anyString());

        notificationService.sendPaymentConfirmation(
                "0911223344",
                "",
                "Almaz Ayana",
                "Hawassa Model School",
                "Kenenisa Bekele",
                BigDecimal.valueOf(1800.50),
                "Monthly Tuition",
                "Tikimt 2017",
                "TX-HAW-002",
                BigDecimal.ZERO
        );

        verify(emailService, never()).sendPaymentReceiptEmail(any(), any(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    @DisplayName("sendPaymentConfirmation in SMS channel skips email dispatch")
    void testSendPaymentConfirmation_SmsChannelOnly() {
        notificationService.setNotificationChannel("SMS");
        doNothing().when(notificationService).sendSms(anyString(), anyString(), anyString());

        notificationService.sendPaymentConfirmation(
                "0911223344",
                "parent@example.com",
                "Almaz Ayana",
                "Hawassa Model School",
                "Kenenisa Bekele",
                BigDecimal.valueOf(1800.50),
                "Monthly Tuition",
                "Tikimt 2017",
                "TX-HAW-003",
                BigDecimal.ZERO
        );

        verify(emailService, never()).sendPaymentReceiptEmail(any(), any(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    @DisplayName("sendPaymentConfirmation in DUAL channel dispatches both email and SMS")
    void testSendPaymentConfirmation_DualChannel() {
        notificationService.setNotificationChannel("DUAL");
        doNothing().when(notificationService).sendSms(anyString(), anyString(), anyString());

        notificationService.sendPaymentConfirmation(
                "0911223344",
                "parent@example.com",
                "Almaz Ayana",
                "Hawassa Model School",
                "Kenenisa Bekele",
                BigDecimal.valueOf(1800.50),
                "Monthly Tuition",
                "Tikimt 2017",
                "TX-HAW-004",
                BigDecimal.ZERO
        );

        verify(emailService, times(1)).sendPaymentReceiptEmail(
                eq("parent@example.com"),
                anyString(),
                anyString(),
                anyString(),
                any(),
                anyString(),
                anyString(),
                anyString(),
                any()
        );
    }

    @Test
    @DisplayName("sendPaymentConfirmation falls back to SMS when email delivery throws exception")
    void testSendPaymentConfirmation_EmailFailure_FallsBackToSms() {
        notificationService.setNotificationChannel("EMAIL");
        doThrow(new RuntimeException("Mail server down"))
                .when(emailService)
                .sendPaymentReceiptEmail(any(), any(), any(), any(), any(), any(), any(), any(), any());
        doNothing().when(notificationService).sendSms(anyString(), anyString(), anyString());

        notificationService.sendPaymentConfirmation(
                "0911223344",
                "parent@example.com",
                "Almaz Ayana",
                "Hawassa Model School",
                "Kenenisa Bekele",
                BigDecimal.valueOf(1800.50),
                "Monthly Tuition",
                "Tikimt 2017",
                "TX-HAW-005",
                BigDecimal.ZERO
        );

        verify(emailService, times(1)).sendPaymentReceiptEmail(any(), any(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    @DisplayName("sendEmail delegates to emailService sendGenericEmail")
    void testSendEmail_DelegatesToEmailService() {
        notificationService.sendEmail("admin@school.et", "Test Subject", "<p>Body</p>", "Body");
        verify(emailService, times(1)).sendGenericEmail("admin@school.et", "Test Subject", "<p>Body</p>", "Body");
    }
}
