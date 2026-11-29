package com.schoolpay.service;

import jakarta.mail.internet.MimeMessage;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Deque;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ConcurrentLinkedDeque;

@Service
@Slf4j
public class EmailService {

    @Autowired(required = false)
    private JavaMailSender mailSender;

    @Value("${app.email.enabled:true}")
    private boolean emailEnabled = true;

    @Value("${app.email.from:noreply@schoolpay.et}")
    private String emailFrom = "noreply@schoolpay.et";

    @Value("${app.email.sandbox-mode:true}")
    private boolean sandboxMode = true;

    @Value("${spring.mail.username:}")
    private String smtpUsername = "";

    @Value("${spring.mail.host:smtp.gmail.com}")
    private String smtpHost = "smtp.gmail.com";

    private static final int MAX_AUDIT_RECORDS = 500;
    private final Deque<SentEmailRecord> sentEmailRecords = new ConcurrentLinkedDeque<>();

    @Getter
    @Builder
    @AllArgsConstructor
    public static class SentEmailRecord {
        private final String to;
        private final String subject;
        private final String htmlBody;
        private final String textBody;
        private final LocalDateTime timestamp;
        private final boolean sandbox;
    }

    /**
     * Inspect all recorded emails (most recent last).
     */
    public List<SentEmailRecord> getSentEmailList() {
        return new ArrayList<>(sentEmailRecords);
    }

    /**
     * Inspect recent email records.
     */
    public Deque<SentEmailRecord> getSentEmailRecords() {
        return sentEmailRecords;
    }

    /**
     * Retrieve the most recently sent email record.
     */
    public SentEmailRecord getLastSentEmail() {
        return sentEmailRecords.peekLast();
    }

    /**
     * Clear all recorded emails (primarily for testing).
     */
    public void clearSentEmails() {
        sentEmailRecords.clear();
    }

    /**
     * Generic email sender handling sandbox mode, plain text fallback, and HTML rendering.
     */
    public boolean sendGenericEmail(String toEmail, String subject, String htmlBody, String textBody) {
        if (toEmail == null || toEmail.trim().isEmpty()) {
            log.warn("Email dispatch skipped: recipient email address is blank. Subject: {}", subject);
            return false;
        }

        if (!emailEnabled) {
            log.info("Email dispatch skipped: app.email.enabled is false. Recipient: {}, Subject: {}", toEmail, subject);
            return false;
        }

        String recipient = toEmail.trim();
        String plainText = (textBody != null && !textBody.isBlank()) ? textBody : stripHtml(htmlBody);
        String finalHtml = (htmlBody != null && !htmlBody.isBlank()) ? htmlBody : wrapInBaseHtml(subject, "<pre>" + plainText + "</pre>");

        boolean isSandbox = sandboxMode || mailSender == null || smtpUsername == null || smtpUsername.trim().isEmpty();

        if (isSandbox) {
            log.info("[EMAIL SANDBOX] Email to: {} | Subject: {}\nBody:\n{}\n", recipient, subject, plainText);
            recordSentEmail(recipient, subject, finalHtml, plainText, true);
            return true;
        }

        try {
            MimeMessage mimeMessage = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(mimeMessage, true, StandardCharsets.UTF_8.name());
            helper.setFrom(emailFrom, "SchoolPay Ethiopia");
            helper.setReplyTo(emailFrom);
            helper.setTo(recipient);
            helper.setSubject(subject);
            helper.setText(plainText, finalHtml);

            // Embed SchoolPay branding logo if available
            try {
                ClassPathResource logoResource = new ClassPathResource("static/images/logo.png");
                if (logoResource.exists()) {
                    helper.addInline("schoolpay-logo", logoResource, "image/png");
                }
            } catch (Exception e) {
                log.debug("Notice: static logo resource not found, falling back to text banner: {}", e.getMessage());
            }

            // Standard transactional headers to improve inbox deliverability and prevent spam classification
            mimeMessage.setHeader("X-Mailer", "SchoolPay Ethiopia Notification Engine");
            mimeMessage.setHeader("Auto-Submitted", "auto-generated");
            mimeMessage.setHeader("X-Auto-Response-Suppress", "All");

            mailSender.send(mimeMessage);
            log.info("[EMAIL SENT] Successfully sent email to: {} | Subject: {}", recipient, subject);
            recordSentEmail(recipient, subject, finalHtml, plainText, false);
            return true;
        } catch (Exception e) {
            log.error("Failed to deliver email to: {} | Subject: {}. Error: {}", recipient, subject, e.getMessage(), e);
            // Record in audit queue as attempted/fallback for resilience
            recordSentEmail(recipient, subject, finalHtml, plainText, true);
            return false;
        }
    }

    /**
     * 1. Registration Received Email
     */
    public void sendRegistrationReceivedEmail(String toEmail, String contactName, String schoolName, Long registrationId) {
        String safeContact = escapeHtml(contactName != null ? contactName : "School Administrator");
        String safeSchool = escapeHtml(schoolName != null ? schoolName : "Your School");
        String refCode = "REG-" + (registrationId != null ? registrationId : "PENDING");
        String subject = "SchoolPay Registration Received - " + safeSchool + " (" + refCode + ")";

        String contentHtml = ""
                + "<p style=\"font-size: 16px; margin-bottom: 20px;\">Dear <strong>" + safeContact + "</strong>,</p>"
                + "<p style=\"font-size: 15px; line-height: 1.6; margin-bottom: 20px;\">"
                + "Thank you for applying to onboard <strong>" + safeSchool + "</strong> on <strong>SchoolPay Ethiopia</strong>. "
                + "We have safely received your registration application and our verification team has begun reviewing your details."
                + "</p>"
                + "<div style=\"background-color: #F5F3FF; border-left: 4px solid #5C42B3; border-radius: 8px; padding: 18px; margin: 24px 0;\">"
                + "  <table style=\"width: 100%; border-collapse: collapse; font-size: 14px;\">"
                + "    <tr><td style=\"padding: 6px 0; color: #4B5563; font-weight: 600;\">Registration Reference:</td><td style=\"padding: 6px 0; font-weight: bold; color: #5C42B3;\">" + refCode + "</td></tr>"
                + "    <tr><td style=\"padding: 6px 0; color: #4B5563; font-weight: 600;\">School Name:</td><td style=\"padding: 6px 0; color: #1E1B4B;\">" + safeSchool + "</td></tr>"
                + "    <tr><td style=\"padding: 6px 0; color: #4B5563; font-weight: 600;\">Contact Person:</td><td style=\"padding: 6px 0; color: #1E1B4B;\">" + safeContact + "</td></tr>"
                + "    <tr><td style=\"padding: 6px 0; color: #4B5563; font-weight: 600;\">Status:</td><td style=\"padding: 6px 0; color: #D97706; font-weight: 600;\">Pending Super Admin Review</td></tr>"
                + "  </table>"
                + "</div>"
                + "<h3 style=\"color: #1E1B4B; font-size: 16px; margin-top: 24px; margin-bottom: 12px;\">What Happens Next?</h3>"
                + "<ul style=\"font-size: 14px; line-height: 1.8; color: #374151; padding-left: 20px;\">"
                + "  <li>Our compliance team will verify your school's credentials within <strong>24 business hours</strong>.</li>"
                + "  <li>Upon approval, your login phone number and a secure temporary password will be delivered directly to this email address.</li>"
                + "  <li>You will then be able to log in, configure academic fee structures, and begin accepting Telebirr and CBE payments.</li>"
                + "</ul>"
                + "<p style=\"font-size: 14px; color: #6B7280; margin-top: 24px;\">If you have any questions or need urgent assistance, reply to this email or contact us at <a href=\"mailto:support@schoolpay.et\" style=\"color: #5C42B3; font-weight: bold; text-decoration: none;\">support@schoolpay.et</a> quoting your reference <strong>" + refCode + "</strong>.</p>";

        String plainText = "Dear " + safeContact + ",\n\n"
                + "Thank you for registering " + safeSchool + " with SchoolPay Ethiopia.\n"
                + "Your registration application has been received and is pending review.\n\n"
                + "Registration Reference: " + refCode + "\n"
                + "School Name: " + safeSchool + "\n"
                + "Contact Person: " + safeContact + "\n"
                + "Status: Pending Super Admin Review\n\n"
                + "What happens next:\n"
                + "- Our team will verify your details within 24 hours.\n"
                + "- Upon approval, your administrator login credentials will be delivered to this email.\n\n"
                + "Support: support@schoolpay.et (Ref: " + refCode + ")\n"
                + "SchoolPay Ethiopia - https://schoolpay.et";

        String html = wrapInBaseHtml("School Registration Received", contentHtml);
        sendGenericEmail(toEmail, subject, html, plainText);
    }

    /**
     * 2. Registration Approved Email
     */
    public void sendRegistrationApprovedEmail(String toEmail, String contactName, String schoolName, String loginPhone, String tempPassword, String portalUrl) {
        String safeContact = escapeHtml(contactName != null ? contactName : "Administrator");
        String safeSchool = escapeHtml(schoolName != null ? schoolName : "Your School");
        String safePhone = escapeHtml(loginPhone != null ? loginPhone : "");
        String safeUrl = (portalUrl != null && !portalUrl.isBlank()) ? portalUrl : "https://schoolpay.et/login";
        String subject = "Welcome to SchoolPay! Registration Approved for " + safeSchool;

        String contentHtml = ""
                + "<div style=\"text-align: center; margin-bottom: 24px;\">"
                + "  <span style=\"background-color: #ECFDF5; color: #059669; font-weight: 700; font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em; padding: 6px 14px; border-radius: 9999px;\">Approved &amp; Active</span>"
                + "</div>"
                + "<p style=\"font-size: 16px; margin-bottom: 20px;\">Dear <strong>" + safeContact + "</strong>,</p>"
                + "<p style=\"font-size: 15px; line-height: 1.6; margin-bottom: 20px;\">"
                + "Congratulations! Your registration for <strong>" + safeSchool + "</strong> has been officially approved. "
                + "Your school portal is now active on SchoolPay."
                + "</p>"
                + "<div style=\"background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 10px; padding: 22px; margin: 24px 0;\">"
                + "  <h3 style=\"margin-top: 0; color: #5C42B3; font-size: 16px; font-weight: 700; border-bottom: 1px solid #E2E8F0; padding-bottom: 10px;\">Administrator Access Credentials</h3>"
                + "  <table style=\"width: 100%; border-collapse: collapse; font-size: 14px; margin-top: 12px;\">"
                + "    <tr><td style=\"padding: 8px 0; color: #4B5563; font-weight: 600;\">Portal URL:</td><td style=\"padding: 8px 0;\"><a href=\"" + safeUrl + "\" style=\"color: #5C42B3; font-weight: bold; text-decoration: none;\">" + safeUrl + "</a></td></tr>"
                + "    <tr><td style=\"padding: 8px 0; color: #4B5563; font-weight: 600;\">Login Phone:</td><td style=\"padding: 8px 0; font-family: monospace; font-size: 15px; font-weight: bold; color: #1E1B4B;\">" + safePhone + "</td></tr>"
                + "    <tr><td style=\"padding: 8px 0; color: #4B5563; font-weight: 600;\">Temporary Password:</td><td style=\"padding: 8px 0; font-family: monospace; font-size: 16px; font-weight: bold; color: #DC2626; letter-spacing: 1px;\">" + tempPassword + "</td></tr>"
                + "  </table>"
                + "</div>"
                + "<div style=\"text-align: center; margin: 30px 0;\">"
                + "  <a href=\"" + safeUrl + "\" style=\"background-color: #5C42B3; color: #ffffff; font-weight: bold; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-size: 15px; display: inline-block; box-shadow: 0 4px 6px -1px rgba(92, 66, 179, 0.2);\">Sign In to SchoolPay Portal</a>"
                + "</div>"
                + "<div style=\"background-color: #FEF3C7; border-left: 4px solid #F59E0B; border-radius: 6px; padding: 14px; margin: 20px 0; font-size: 13px; color: #92400E;\">"
                + "  <strong>Security Reminder:</strong> Please sign in immediately and update your password under <em>Settings &gt; Profile</em>. Never share this temporary password with anyone."
                + "</div>"
                + "<p style=\"font-size: 14px; color: #4B5563; line-height: 1.6; margin-top: 24px;\">"
                + "Need help setting up your students or fee plans? Our onboarding specialists are here to guide you: "
                + "<a href=\"mailto:support@schoolpay.et\" style=\"color: #5C42B3; font-weight: 600; text-decoration: none;\">support@schoolpay.et</a>."
                + "</p>";

        String plainText = "Dear " + safeContact + ",\n\n"
                + "Congratulations! Your registration for " + safeSchool + " has been approved.\n"
                + "Your SchoolPay portal is now active.\n\n"
                + "--- LOGIN CREDENTIALS ---\n"
                + "Portal URL: " + safeUrl + "\n"
                + "Login Phone: " + safePhone + "\n"
                + "Temporary Password: " + tempPassword + "\n\n"
                + "Please log in at " + safeUrl + " and change your temporary password immediately.\n\n"
                + "Support: support@schoolpay.et\n"
                + "SchoolPay Ethiopia - https://schoolpay.et";

        String html = wrapInBaseHtml("School Registration Approved", contentHtml);
        sendGenericEmail(toEmail, subject, html, plainText);
    }

    /**
     * 3. Registration Rejected Email
     */
    public void sendRegistrationRejectedEmail(String toEmail, String contactName, String schoolName, String reason) {
        String safeContact = escapeHtml(contactName != null ? contactName : "Applicant");
        String safeSchool = escapeHtml(schoolName != null ? schoolName : "Your School");
        String safeReason = escapeHtml(reason != null && !reason.isBlank() ? reason : "Information provided could not be verified");
        String subject = "Update regarding your SchoolPay Registration - " + safeSchool;

        String contentHtml = ""
                + "<div style=\"text-align: center; margin-bottom: 24px;\">"
                + "  <span style=\"background-color: #FEE2E2; color: #DC2626; font-weight: 700; font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em; padding: 6px 14px; border-radius: 9999px;\">Application Status Update</span>"
                + "</div>"
                + "<p style=\"font-size: 16px; margin-bottom: 20px;\">Dear <strong>" + safeContact + "</strong>,</p>"
                + "<p style=\"font-size: 15px; line-height: 1.6; margin-bottom: 20px;\">"
                + "Thank you for your interest in onboarding <strong>" + safeSchool + "</strong> on SchoolPay Ethiopia. "
                + "After carefully reviewing your registration details, our verification team was unable to approve your application at this time."
                + "</p>"
                + "<div style=\"background-color: #FEF2F2; border-left: 4px solid #EF4444; border-radius: 8px; padding: 18px; margin: 24px 0;\">"
                + "  <h4 style=\"margin-top: 0; color: #991B1B; font-size: 14px; text-transform: uppercase; letter-spacing: 0.05em;\">Reason for Decision:</h4>"
                + "  <p style=\"font-size: 14px; color: #7F1D1D; margin: 8px 0 0 0; line-height: 1.6;\">" + safeReason + "</p>"
                + "</div>"
                + "<h3 style=\"color: #1E1B4B; font-size: 15px; margin-top: 24px; margin-bottom: 10px;\">Next Steps &amp; Appeal</h3>"
                + "<p style=\"font-size: 14px; color: #4B5563; line-height: 1.6;\">"
                + "If you believe this decision was made in error or if you have updated school licensing / tax documents to provide, please respond directly to this email or reach out to our team at "
                + "<a href=\"mailto:support@schoolpay.et\" style=\"color: #5C42B3; font-weight: bold; text-decoration: none;\">support@schoolpay.et</a>. We will gladly re-evaluate your application."
                + "</p>";

        String plainText = "Dear " + safeContact + ",\n\n"
                + "Thank you for your interest in SchoolPay Ethiopia for " + safeSchool + ".\n"
                + "After reviewing your application, we were unable to approve the registration at this time.\n\n"
                + "Reason: " + safeReason + "\n\n"
                + "If you would like to provide updated documentation or appeal this decision, please contact us at support@schoolpay.et.\n\n"
                + "SchoolPay Ethiopia - https://schoolpay.et";

        String html = wrapInBaseHtml("Registration Application Update", contentHtml);
        sendGenericEmail(toEmail, subject, html, plainText);
    }

    /**
     * 4. Payment Receipt Email
     */
    public void sendPaymentReceiptEmail(String toEmail, String parentName, String studentName, String schoolName,
                                        BigDecimal amount, String feeTypeName, String period, String txRef,
                                        BigDecimal remainingBalance) {
        String safeParent = escapeHtml(parentName != null ? parentName : "Parent/Guardian");
        String safeStudent = escapeHtml(studentName != null ? studentName : "Student");
        String safeSchool = escapeHtml(schoolName != null ? schoolName : "School");
        String safeFeeType = escapeHtml(feeTypeName != null ? feeTypeName : "Tuition Fee");
        String safePeriod = escapeHtml(period != null ? period : "Academic Term");
        String safeTxRef = escapeHtml(txRef != null ? txRef : "N/A");
        String formattedAmount = String.format(Locale.US, "%.2f", amount != null ? amount : BigDecimal.ZERO);
        String formattedBalance = (remainingBalance != null && remainingBalance.compareTo(BigDecimal.ZERO) > 0)
                ? String.format(Locale.US, "ETB %.2f", remainingBalance)
                : "ETB 0.00 (Fully Settled)";
        String nowStr = LocalDateTime.now().format(DateTimeFormatter.ofPattern("MMM dd, yyyy HH:mm", Locale.ENGLISH));

        String subject = "Payment Receipt: ETB " + formattedAmount + " for " + safeStudent + " (" + safeTxRef + ")";

        String contentHtml = ""
                + "<div style=\"text-align: center; margin-bottom: 24px;\">"
                + "  <span style=\"background-color: #ECFDF5; color: #047857; font-weight: 700; font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em; padding: 6px 14px; border-radius: 9999px;\">&#10003; Payment Verified</span>"
                + "</div>"
                + "<p style=\"font-size: 16px; margin-bottom: 18px;\">Dear <strong>" + safeParent + "</strong>,</p>"
                + "<p style=\"font-size: 15px; line-height: 1.6; margin-bottom: 22px;\">"
                + "Thank you for your payment. Your transaction has been successfully confirmed and credited to <strong>" + safeSchool + "</strong>."
                + "</p>"
                + "<div style=\"background-color: #FAF5FF; border: 1px solid #E9D5FF; border-radius: 10px; padding: 20px; margin: 24px 0;\">"
                + "  <div style=\"text-align: center; border-bottom: 1px dashed #D8B4FE; padding-bottom: 16px; margin-bottom: 16px;\">"
                + "    <div style=\"font-size: 13px; color: #6B7280; text-transform: uppercase; letter-spacing: 0.05em;\">Amount Paid</div>"
                + "    <div style=\"font-size: 28px; font-weight: 800; color: #5C42B3; margin-top: 4px;\">ETB " + formattedAmount + "</div>"
                + "  </div>"
                + "  <table style=\"width: 100%; border-collapse: collapse; font-size: 14px;\">"
                + "    <tr><td style=\"padding: 7px 0; color: #6B7280;\">Transaction Reference:</td><td style=\"padding: 7px 0; font-family: monospace; font-weight: bold; color: #1E1B4B; text-align: right;\">" + safeTxRef + "</td></tr>"
                + "    <tr><td style=\"padding: 7px 0; color: #6B7280;\">Student:</td><td style=\"padding: 7px 0; font-weight: 600; color: #1E1B4B; text-align: right;\">" + safeStudent + "</td></tr>"
                + "    <tr><td style=\"padding: 7px 0; color: #6B7280;\">School:</td><td style=\"padding: 7px 0; color: #1E1B4B; text-align: right;\">" + safeSchool + "</td></tr>"
                + "    <tr><td style=\"padding: 7px 0; color: #6B7280;\">Fee Description:</td><td style=\"padding: 7px 0; color: #1E1B4B; text-align: right;\">" + safeFeeType + "</td></tr>"
                + "    <tr><td style=\"padding: 7px 0; color: #6B7280;\">Billing Period:</td><td style=\"padding: 7px 0; color: #1E1B4B; text-align: right;\">" + safePeriod + "</td></tr>"
                + "    <tr><td style=\"padding: 7px 0; color: #6B7280;\">Remaining Balance:</td><td style=\"padding: 7px 0; font-weight: bold; color: " + (remainingBalance != null && remainingBalance.compareTo(BigDecimal.ZERO) > 0 ? "#D97706" : "#059669") + "; text-align: right;\">" + formattedBalance + "</td></tr>"
                + "    <tr><td style=\"padding: 7px 0; color: #6B7280;\">Date &amp; Time:</td><td style=\"padding: 7px 0; color: #1E1B4B; text-align: right;\">" + nowStr + "</td></tr>"
                + "  </table>"
                + "</div>"
                + "<p style=\"font-size: 13px; color: #6B7280; text-align: center; margin-top: 24px;\">"
                + "This is an official digital receipt issued by SchoolPay Ethiopia. Please retain this email for your accounting records."
                + "</p>";

        String plainText = "Dear " + safeParent + ",\n\n"
                + "Payment Confirmation Receipt:\n"
                + "Amount Paid: ETB " + formattedAmount + "\n"
                + "Reference: " + safeTxRef + "\n"
                + "Student: " + safeStudent + "\n"
                + "School: " + safeSchool + "\n"
                + "Fee Type: " + safeFeeType + "\n"
                + "Period: " + safePeriod + "\n"
                + "Remaining Balance: " + formattedBalance + "\n"
                + "Date: " + nowStr + "\n\n"
                + "Thank you for using SchoolPay Ethiopia.\n"
                + "Support: support@schoolpay.et";

        String html = wrapInBaseHtml("Payment Receipt", contentHtml);
        sendGenericEmail(toEmail, subject, html, plainText);
    }

    /**
     * SchoolPay branded HTML wrapper.
     */
    private String wrapInBaseHtml(String title, String bodyContent) {
        return "<!DOCTYPE html>\n"
                + "<html lang=\"en\">\n"
                + "<head>\n"
                + "  <meta charset=\"UTF-8\">\n"
                + "  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n"
                + "  <title>" + escapeHtml(title) + "</title>\n"
                + "</head>\n"
                + "<body style=\"margin: 0; padding: 0; background-color: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1E1B4B;\">\n"
                + "  <div style=\"max-width: 600px; margin: 30px auto; background-color: #FFFFFF; border-radius: 12px; border: 1px solid #E2E8F0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);\">\n"
                + "    <!-- Header Banner -->\n"
                + "    <div style=\"background: linear-gradient(135deg, #5C42B3 0%, #44308A 100%); padding: 32px 24px; text-align: center;\">\n"
                + "      <div style=\"display: inline-block; background-color: #FFFFFF; padding: 10px; border-radius: 16px; margin-bottom: 14px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);\">\n"
                + "        <img src=\"cid:schoolpay-logo\" alt=\"SchoolPay Logo\" width=\"48\" height=\"48\" style=\"display: block; border-radius: 8px; margin: 0 auto;\" />\n"
                + "      </div>\n"
                + "      <h1 style=\"margin: 0; color: #FFFFFF; font-size: 24px; font-weight: 800; letter-spacing: -0.02em;\">SchoolPay Ethiopia</h1>\n"
                + "      <p style=\"margin: 6px 0 0 0; color: #DDD6FE; font-size: 13px; font-weight: 500;\">Modern School Fee Management &amp; Digital Payments</p>\n"
                + "    </div>\n"
                + "    <!-- Card Body -->\n"
                + "    <div style=\"padding: 32px 28px;\">\n"
                + bodyContent + "\n"
                + "    </div>\n"
                + "    <!-- Footer -->\n"
                + "    <div style=\"background-color: #F8FAFC; border-top: 1px solid #E2E8F0; padding: 20px 24px; text-align: center; font-size: 12px; color: #6B7280;\">\n"
                + "      <p style=\"margin: 0 0 6px 0; font-weight: 600; color: #4B5563;\">SchoolPay Ethiopia &bull; Addis Ababa, Ethiopia</p>\n"
                + "      <p style=\"margin: 0 0 8px 0;\">Questions? Contact <a href=\"mailto:support@schoolpay.et\" style=\"color: #5C42B3; text-decoration: none; font-weight: bold;\">support@schoolpay.et</a></p>\n"
                + "      <p style=\"margin: 0; font-size: 11px; color: #9CA3AF;\">This is an automated system notification. Please do not reply directly to this email unless directed.</p>\n"
                + "    </div>\n"
                + "  </div>\n"
                + "</body>\n"
                + "</html>";
    }

    private void recordSentEmail(String to, String subject, String html, String text, boolean isSandbox) {
        if (sentEmailRecords.size() >= MAX_AUDIT_RECORDS) {
            sentEmailRecords.pollFirst();
        }
        sentEmailRecords.add(SentEmailRecord.builder()
                .to(to)
                .subject(subject)
                .htmlBody(html)
                .textBody(text)
                .timestamp(LocalDateTime.now())
                .sandbox(isSandbox)
                .build());
    }

    private String escapeHtml(String text) {
        if (text == null) return "";
        return text.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;");
    }

    private String stripHtml(String html) {
        if (html == null) return "";
        return html.replaceAll("<[^>]*>", " ")
                .replaceAll("\\s+", " ")
                .trim();
    }
}
