package com.schoolpay;

import com.schoolpay.service.EmailService;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.util.List;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class EmailServiceTest {

    private EmailService emailService;

    @BeforeEach
    void setUp() {
        emailService = new EmailService();
        // Configure in sandbox mode (mailSender is null, credentials blank)
        ReflectionTestUtils.setField(emailService, "sandboxMode", true);
        ReflectionTestUtils.setField(emailService, "emailEnabled", true);
        ReflectionTestUtils.setField(emailService, "emailFrom", "noreply@schoolpay.et");
        emailService.clearSentEmails();
    }

    @Test
    @DisplayName("sendRegistrationReceivedEmail records formatted email in sandbox audit deque")
    void testSendRegistrationReceivedEmail() {
        emailService.sendRegistrationReceivedEmail(
                "director@bluenile.et",
                "Birtukan Tadesse",
                "Blue Nile Academy",
                42L
        );

        List<EmailService.SentEmailRecord> sent = emailService.getSentEmailList();
        assertEquals(1, sent.size());

        EmailService.SentEmailRecord record = sent.get(0);
        assertEquals("director@bluenile.et", record.getTo());
        assertTrue(record.getSubject().contains("Blue Nile Academy"));
        assertTrue(record.getSubject().contains("REG-42"));
        assertTrue(record.getHtmlBody().contains("REG-42"));
        assertTrue(record.getHtmlBody().contains("Blue Nile Academy"));
        assertTrue(record.getHtmlBody().contains("Birtukan Tadesse"));
        assertTrue(record.getTextBody().contains("REG-42"));
        assertTrue(record.isSandbox());
        assertNotNull(record.getTimestamp());
    }

    @Test
    @DisplayName("sendRegistrationApprovedEmail includes credentials and portal URL")
    void testSendRegistrationApprovedEmail() {
        emailService.sendRegistrationApprovedEmail(
                "director@bluenile.et",
                "Birtukan Tadesse",
                "Blue Nile Academy",
                "0912000002",
                "SP123456",
                "https://schoolpay.et/login"
        );

        EmailService.SentEmailRecord record = emailService.getLastSentEmail();
        assertNotNull(record);
        assertEquals("director@bluenile.et", record.getTo());
        assertTrue(record.getSubject().contains("Blue Nile Academy"));
        assertTrue(record.getHtmlBody().contains("0912000002"));
        assertTrue(record.getHtmlBody().contains("SP123456"));
        assertTrue(record.getHtmlBody().contains("https://schoolpay.et/login"));
        assertTrue(record.getTextBody().contains("SP123456"));
    }

    @Test
    @DisplayName("sendRegistrationRejectedEmail includes rejection reason")
    void testSendRegistrationRejectedEmail() {
        emailService.sendRegistrationRejectedEmail(
                "applicant@school.et",
                "Abebe Kebede",
                "Addis Stars Academy",
                "Incomplete registration documents"
        );

        EmailService.SentEmailRecord record = emailService.getLastSentEmail();
        assertNotNull(record);
        assertEquals("applicant@school.et", record.getTo());
        assertTrue(record.getSubject().contains("Addis Stars Academy"));
        assertTrue(record.getHtmlBody().contains("Incomplete registration documents"));
        assertTrue(record.getTextBody().contains("Incomplete registration documents"));
    }

    @Test
    @DisplayName("sendPaymentReceiptEmail formats ETB currency, student name, and transaction reference")
    void testSendPaymentReceiptEmail() {
        emailService.sendPaymentReceiptEmail(
                "parent@example.com",
                "Almaz Ayana",
                "Kenenisa Bekele",
                "Hawassa Model School",
                BigDecimal.valueOf(2500.50),
                "Tuition Fee",
                "Meskerem 2017",
                "TX-99887766",
                BigDecimal.valueOf(500.00)
        );

        EmailService.SentEmailRecord record = emailService.getLastSentEmail();
        assertNotNull(record);
        assertEquals("parent@example.com", record.getTo());
        assertTrue(record.getSubject().contains("2500.50"));
        assertTrue(record.getSubject().contains("Kenenisa Bekele"));
        assertTrue(record.getSubject().contains("TX-99887766"));
        assertTrue(record.getHtmlBody().contains("ETB 2500.50"));
        assertTrue(record.getHtmlBody().contains("Hawassa Model School"));
        assertTrue(record.getHtmlBody().contains("Meskerem 2017"));
        assertTrue(record.getHtmlBody().contains("500.00"));
    }

    @Test
    @DisplayName("sendPaymentReceiptEmail displays fully settled badge when remaining balance is zero")
    void testSendPaymentReceiptEmail_ZeroBalance() {
        emailService.sendPaymentReceiptEmail(
                "parent@example.com",
                "Almaz Ayana",
                "Kenenisa Bekele",
                "Hawassa Model School",
                BigDecimal.valueOf(1500.00),
                "Registration Fee",
                "Annual 2017",
                "TX-11223344",
                BigDecimal.ZERO
        );

        EmailService.SentEmailRecord record = emailService.getLastSentEmail();
        assertNotNull(record);
        assertTrue(record.getHtmlBody().contains("ETB 0.00 (Fully Settled)"));
        assertTrue(record.getTextBody().contains("ETB 0.00 (Fully Settled)"));
    }

    @Test
    @DisplayName("sendGenericEmail dispatches through JavaMailSender when sandboxMode is false")
    void testSendGenericEmail_LiveJavaMailSender() {
        JavaMailSender mockMailSender = mock(JavaMailSender.class);
        Session session = Session.getInstance(new Properties());
        MimeMessage mimeMessage = new MimeMessage(session);
        when(mockMailSender.createMimeMessage()).thenReturn(mimeMessage);

        ReflectionTestUtils.setField(emailService, "mailSender", mockMailSender);
        ReflectionTestUtils.setField(emailService, "sandboxMode", false);
        ReflectionTestUtils.setField(emailService, "smtpUsername", "smtp-user@schoolpay.et");

        boolean result = emailService.sendGenericEmail(
                "principal@harar.edu.et",
                "Live Notification Subject",
                "<p>Content</p>",
                "Content"
        );

        assertTrue(result);
        verify(mockMailSender, times(1)).createMimeMessage();
        verify(mockMailSender, times(1)).send(mimeMessage);

        EmailService.SentEmailRecord record = emailService.getLastSentEmail();
        assertNotNull(record);
        assertEquals("principal@harar.edu.et", record.getTo());
        assertFalse(record.isSandbox(), "Record should indicate live SMTP delivery");
    }

    @Test
    @DisplayName("sendGenericEmail gracefully captures JavaMailSender exception and falls back")
    void testSendGenericEmail_JavaMailSenderThrowsException() {
        JavaMailSender mockMailSender = mock(JavaMailSender.class);
        Session session = Session.getInstance(new Properties());
        MimeMessage mimeMessage = new MimeMessage(session);
        when(mockMailSender.createMimeMessage()).thenReturn(mimeMessage);
        doThrow(new MailSendException("SMTP connection refused")).when(mockMailSender).send(any(MimeMessage.class));

        ReflectionTestUtils.setField(emailService, "mailSender", mockMailSender);
        ReflectionTestUtils.setField(emailService, "sandboxMode", false);
        ReflectionTestUtils.setField(emailService, "smtpUsername", "smtp-user@schoolpay.et");

        boolean result = emailService.sendGenericEmail(
                "principal@harar.edu.et",
                "Live Notification Subject",
                "<p>Content</p>",
                "Content"
        );

        assertFalse(result);
        EmailService.SentEmailRecord record = emailService.getLastSentEmail();
        assertNotNull(record);
        assertTrue(record.isSandbox(), "Failed live delivery falls back to sandbox audit flag");
    }

    @Test
    @DisplayName("sendGenericEmail gracefully handles blank email without error")
    void testSendGenericEmail_BlankRecipient() {
        boolean result = emailService.sendGenericEmail("", "Test Subject", "<p>Hello</p>", "Hello");
        assertFalse(result);
        assertEquals(0, emailService.getSentEmailList().size());
    }

    @Test
    @DisplayName("sendGenericEmail respects emailEnabled toggle")
    void testSendGenericEmail_Disabled() {
        ReflectionTestUtils.setField(emailService, "emailEnabled", false);
        boolean result = emailService.sendGenericEmail("test@schoolpay.et", "Test Subject", "<p>Hello</p>", "Hello");
        assertFalse(result);
        assertEquals(0, emailService.getSentEmailList().size());
    }
}
