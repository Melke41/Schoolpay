package com.schoolpay.service;

import com.africastalking.AfricasTalking;
import com.africastalking.SmsService;
import com.africastalking.sms.Recipient;
import com.schoolpay.config.SmsConfig;
import com.schoolpay.dto.ReminderDetail;
import com.schoolpay.dto.ReminderResult;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.model.CalendarType;
import com.schoolpay.model.FeeType;
import com.schoolpay.model.Payment;
import com.schoolpay.model.ReminderLog;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.repository.FeeTypeRepository;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.ReminderLogRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.util.SecurityUtil;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Map;
import java.time.Month;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;

import com.schoolpay.annotation.CrossTenantAccess;

@Service
@Slf4j
@CrossTenantAccess(reason = "Cross-tenant reminder dispatch and audit detection")
public class NotificationService {

    @Autowired
    private SmsConfig smsConfig;

    @Autowired(required = false)
    private StudentRepository studentRepository;

    @Autowired(required = false)
    private FeeTypeRepository feeTypeRepository;

    @Autowired(required = false)
    private PaymentRepository paymentRepository;

    @Autowired(required = false)
    private SchoolRepository schoolRepository;

    @Autowired(required = false)
    private ReminderLogRepository reminderLogRepository;

    @Autowired(required = false)
    private SecurityUtil securityUtil;

    @Autowired(required = false)
    private ChargeQueryService chargeQueryService;

    @Autowired(required = false)
    private NotificationCenterService notificationCenterService;

    @Autowired(required = false)
    private com.schoolpay.repository.ParentRepository parentRepository;

    @Autowired(required = false)
    private NotificationPreferenceService preferenceService;

    @Autowired(required = false)
    private com.schoolpay.util.LogMasker logMasker = new com.schoolpay.util.LogMasker();

    @Autowired(required = false)
    private com.schoolpay.monitoring.SchoolPayMetrics schoolPayMetrics;

    @Autowired(required = false)
    private ExternalCallGuard externalCallGuard;

    @Autowired(required = false)
    private EmailService emailService;

    @org.springframework.beans.factory.annotation.Value("${app.notification.channel:EMAIL}")
    private String notificationChannel = "EMAIL";

    public boolean isEmailChannel() {
        return "EMAIL".equalsIgnoreCase(notificationChannel) || "DUAL".equalsIgnoreCase(notificationChannel);
    }

    public boolean isSmsChannel() {
        return "SMS".equalsIgnoreCase(notificationChannel) || "DUAL".equalsIgnoreCase(notificationChannel);
    }

    public void setNotificationChannel(String notificationChannel) {
        this.notificationChannel = notificationChannel;
    }

    private final java.util.concurrent.ExecutorService smsTimeoutExecutor =
            java.util.concurrent.Executors.newFixedThreadPool(4, r -> {
                Thread t = new Thread(r, "sms-dispatch");
                t.setDaemon(true);
                return t;
            });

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
        sendPaymentConfirmation(phone, null, null, null, studentName, amount, feeTypeName, period, txRef, null);
    }

    public void sendPaymentConfirmation(
            String phone,
            String studentName,
            BigDecimal amount,
            String feeTypeName,
            String period,
            String txRef,
            BigDecimal remainingBalance) {
        sendPaymentConfirmation(phone, null, null, null, studentName, amount, feeTypeName, period, txRef, remainingBalance);
    }

    public void sendPaymentConfirmation(
            String phone,
            String email,
            String parentName,
            String schoolName,
            String studentName,
            BigDecimal amount,
            String feeTypeName,
            String period,
            String txRef,
            BigDecimal remainingBalance) {

        boolean emailSent = false;
        if (isEmailChannel() && email != null && !email.trim().isEmpty() && emailService != null) {
            try {
                emailService.sendPaymentReceiptEmail(
                        email.trim(),
                        parentName != null ? parentName : "Parent/Guardian",
                        studentName,
                        schoolName != null ? schoolName : "SchoolPay",
                        amount,
                        feeTypeName,
                        period,
                        txRef,
                        remainingBalance
                );
                emailSent = true;
            } catch (Exception e) {
                log.error("Failed to send payment receipt email: {}", e.getMessage());
            }
        }

        boolean shouldSendSms = isSmsChannel() || (!emailSent && (phone != null && !phone.isBlank()));
        if (shouldSendSms && phone != null && !phone.isBlank()) {
            String message;
            if (remainingBalance != null && remainingBalance.compareTo(BigDecimal.ZERO) > 0) {
                message = String.format(java.util.Locale.US,
                    "SchoolPay: ETB %.2f paid for %s (%s - %s). Remaining balance: ETB %.2f. Ref: %s. Thank you!",
                    amount, studentName, feeTypeName, period, remainingBalance, txRef
                );
            } else {
                message = String.format(java.util.Locale.US,
                    "SchoolPay: ETB %.2f paid for %s (%s - %s). Ref: %s. Thank you!",
                    amount, studentName, feeTypeName, period, txRef
                );
            }

            java.util.concurrent.CompletableFuture.runAsync(
                    () -> sendSms(phone, message, "payment_confirmation"),
                    smsTimeoutExecutor);
        }
    }

    public void sendEmail(String toEmail, String subject, String htmlBody, String textBody) {
        if (emailService != null) {
            emailService.sendGenericEmail(toEmail, subject, htmlBody, textBody);
        } else {
            log.warn("EmailService not available to send email to {}", toEmail);
        }
    }

    public void sendPaymentReminder(
            String phone,
            String studentName,
            String feeTypeName,
            BigDecimal amount,
            String period) {

        if (parentRepository != null && preferenceService != null) {
            java.util.Optional<com.schoolpay.model.Parent> parentOpt = parentRepository.findByPhone(phone);
            if (parentOpt.isPresent() && !preferenceService.shouldSendSmsToParent(parentOpt.get().getId(), "payment_reminder")) {
                log.info("SMS reminder skipped — parent {} has opted out", logMasker.maskPhone(phone));
                return;
            }
        }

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
        dispatchSms(phone, message, type, false);
    }

    public enum Dispatch { ACCEPTED, SANDBOX, REJECTED, UNCERTAIN }

    public Dispatch receiptNotice(String phone, boolean amharic) {
        String message = amharic
                ? "SchoolPay: ደረሰኝዎ ዝግጁ ነው። በወላጅ መለያዎ የክፍያ ታሪክን ይመልከቱ።"
                : "SchoolPay: Your receipt is ready. Sign in to your parent account and open payment history.";
        return dispatchSms(phone, message, "payment_confirmation", true);
    }

    private Dispatch dispatchSms(String phone, String message, String type, boolean queued) {
        try {
            if (schoolPayMetrics != null) {
                schoolPayMetrics.recordSmsSent(type);
            }

            // Format Ethiopian phone number for AT
            // 0911234567 → +251911234567
            String formattedPhone = formatPhoneNumber(phone);

            boolean sandboxMode = smsConfig.isSandboxMode();

            if (sandboxMode) {
                // In sandbox: log instead of actually sending
                // AT sandbox needs real API setup which costs money
                log.info("SMS [{}] {} — To: {} | Length: {} chars",
                    type,
                    "SANDBOX",
                    logMasker.maskPhone(formattedPhone),
                    message.length());
                return Dispatch.SANDBOX;
            }

            // Production: actually send via Africa's Talking with bounded timeout, retries, and circuit breaker
            java.util.concurrent.Callable<List<Recipient>> atCall = () -> {
                SmsService smsService = AfricasTalking.getService(AfricasTalking.SERVICE_SMS);
                java.util.concurrent.Future<List<Recipient>> future = smsTimeoutExecutor.submit(() ->
                        (smsConfig.getSenderId() != null && !smsConfig.getSenderId().trim().isEmpty())
                                ? smsService.send(message, smsConfig.getSenderId(), new String[]{formattedPhone}, true)
                                : smsService.send(message, new String[]{formattedPhone}, true));
                try {
                    return future.get(10, java.util.concurrent.TimeUnit.SECONDS);
                } catch (java.util.concurrent.TimeoutException te) {
                    future.cancel(true);
                    throw new java.net.SocketTimeoutException("Africa's Talking SMS timed out after 10s");
                }
            };

            List<Recipient> recipients = (externalCallGuard != null)
                    ? externalCallGuard.execute("africastalking-sms", atCall, queued ? 0 : 2, java.time.Duration.ofMillis(250))
                    : atCall.call();

            if (recipients == null || recipients.size() != 1) return Dispatch.UNCERTAIN;
            String status = recipients.get(0).status;
            if ("Success".equals(status)) {
                log.info("SMS [{}] accepted", type);
                return Dispatch.ACCEPTED;
            }
            log.warn("SMS [{}] was not accepted", type);
            // Retry only definite rejection. A timeout may already have sent an SMS.
            return "Failed".equalsIgnoreCase(status) || "Rejected".equalsIgnoreCase(status)
                    ? Dispatch.REJECTED : Dispatch.UNCERTAIN;
        } catch (Exception e) {
            log.error("SMS [{}] dispatch uncertain ({})", type, e.getClass().getSimpleName());
            return Dispatch.UNCERTAIN;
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

    @Transactional
    public ReminderResult sendBulkPaymentReminders(Long schoolId, Integer month, Integer year) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        List<Student> activeStudents = studentRepository.findBySchoolIdAndIsActiveTrue(schoolId);
        List<FeeType> activeFeeTypes = feeTypeRepository.findBySchoolIdAndIsActiveTrue(schoolId);

        String monthName = Month.of(month).getDisplayName(TextStyle.FULL, Locale.ENGLISH);
        String period = monthName + " " + year;

        int totalChecked = activeStudents.size();
        int totalReminded = 0;
        int totalSkipped = 0;
        int totalAlreadyPaid = 0;
        int totalWithUnpaidFees = 0;
        List<ReminderDetail> details = new ArrayList<>();

        List<ChargeQueryService.StudentReminderClassification> classifications = (chargeQueryService != null)
                ? chargeQueryService.classifyStudentsForReminders(schoolId, month, year)
                : Collections.emptyList();
        Map<Long, ChargeQueryService.StudentReminderClassification> classMap = classifications.stream()
                .collect(Collectors.toMap(c -> c.getStudent().getId(), c -> c, (a, b) -> a));

        for (Student student : activeStudents) {
            List<String> unpaidFeeNames = new ArrayList<>();
            BigDecimal totalOutstanding = BigDecimal.ZERO;

            if (chargeQueryService != null) {
                ChargeQueryService.StudentReminderClassification currentClass = classMap.get(student.getId());
                if (currentClass != null) {
                    unpaidFeeNames = currentClass.getUnpaidFeeNames();
                    totalOutstanding = currentClass.getTotalOutstanding();
                }
            } else {
                boolean hasBus = Boolean.TRUE.equals(student.getHasBus());
                List<FeeType> relevantFeeTypes = activeFeeTypes.stream()
                        .filter(ft -> hasBus || !"BUS".equalsIgnoreCase(ft.getType()))
                        .collect(Collectors.toList());

                List<Payment> payments = paymentRepository.findByStudentIdAndMonthAndYear(student.getId(), month, year);

                for (FeeType ft : relevantFeeTypes) {
                    boolean isPaid = payments.stream()
                            .anyMatch(p -> "PAID".equalsIgnoreCase(p.getStatus())
                                    && p.getFeeType() != null
                                    && p.getFeeType().getId().equals(ft.getId()));
                    if (!isPaid) {
                        unpaidFeeNames.add(ft.getName());
                        totalOutstanding = totalOutstanding.add(ft.getAmount() != null ? ft.getAmount() : BigDecimal.ZERO);
                    }
                }
            }

            boolean hasParent = student.getParent() != null;
            String parentPhone = (hasParent && student.getParent().getPhone() != null)
                    ? student.getParent().getPhone()
                    : null;

            if (!unpaidFeeNames.isEmpty()) {
                totalWithUnpaidFees++;
                if (hasParent && parentPhone != null && !parentPhone.trim().isEmpty()) {
                    if (preferenceService != null && student.getParent() != null
                            && !preferenceService.shouldSendSmsToParent(student.getParent().getId(), "payment_reminder")) {
                        log.info("SMS reminder skipped for student {} — parent {} opted out", student.getId(), logMasker.maskPhone(parentPhone));
                        totalSkipped++;
                        details.add(ReminderDetail.builder()
                                .studentId(student.getId())
                                .studentName(student.getFullName())
                                .grade(student.getGrade())
                                .parentPhone(parentPhone)
                                .hasParentAccount(true)
                                .unpaidFeeNames(unpaidFeeNames)
                                .totalOutstanding(totalOutstanding)
                                .reminderStatus("SKIPPED")
                                .build());
                        continue;
                    }
                    String feeTypesStr = String.join(", ", unpaidFeeNames);
                    try {
                        sendPaymentReminder(parentPhone, student.getFullName(), feeTypesStr, totalOutstanding, period);
                    } catch (Exception e) {
                        log.error("Failed to send reminder for student {}: {}", student.getId(), e.getMessage());
                    }
                    totalReminded++;
                    details.add(ReminderDetail.builder()
                            .studentId(student.getId())
                            .studentName(student.getFullName())
                            .grade(student.getGrade())
                            .parentPhone(parentPhone)
                            .hasParentAccount(true)
                            .unpaidFeeNames(unpaidFeeNames)
                            .totalOutstanding(totalOutstanding)
                            .reminderStatus("SENT")
                            .build());
                } else {
                    totalSkipped++;
                    details.add(ReminderDetail.builder()
                            .studentId(student.getId())
                            .studentName(student.getFullName())
                            .grade(student.getGrade())
                            .parentPhone(null)
                            .hasParentAccount(false)
                            .unpaidFeeNames(unpaidFeeNames)
                            .totalOutstanding(totalOutstanding)
                            .reminderStatus("SKIPPED")
                            .build());
                }
            } else {
                totalAlreadyPaid++;
                details.add(ReminderDetail.builder()
                        .studentId(student.getId())
                        .studentName(student.getFullName())
                        .grade(student.getGrade())
                        .parentPhone(parentPhone)
                        .hasParentAccount(hasParent)
                        .unpaidFeeNames(Collections.emptyList())
                        .totalOutstanding(BigDecimal.ZERO)
                        .reminderStatus("PAID")
                        .build());
            }
        }

        LocalDateTime now = LocalDateTime.now();
        String currentPhone = null;
        try {
            if (securityUtil != null) {
                currentPhone = securityUtil.getCurrentPhone();
            }
        } catch (Exception ignored) {}

        if (reminderLogRepository != null) {
            ReminderLog reminderLog = ReminderLog.builder()
                    .school(school)
                    .month(month)
                    .year(year)
                    .totalReminded(totalReminded)
                    .totalSkipped(totalSkipped)
                    .sentByPhone(currentPhone)
                    .sentAt(now)
                    .build();
            reminderLogRepository.save(reminderLog);
        }

        if (notificationCenterService != null) {
            notificationCenterService.createNotification(
                schoolId,
                "REMINDER_SENT",
                "Payment Reminders Sent",
                String.format("Reminders sent to %d parents for %s %d",
                    totalReminded, monthName, year),
                null,
                "REMINDER"
            );
        }

        return ReminderResult.builder()
                .month(month)
                .year(year)
                .monthName(monthName)
                .schoolId(school.getId())
                .schoolName(school.getName())
                .totalStudentsChecked(totalChecked)
                .totalWithUnpaidFees(totalWithUnpaidFees)
                .totalReminded(totalReminded)
                .totalSkipped(totalSkipped)
                .totalAlreadyPaid(totalAlreadyPaid)
                .details(details)
                .sentAt(now)
                .build();
    }

    public String sendSingleReminder(Long studentId, Long schoolId) {
        Student student = studentRepository.findByIdAndSchoolId(studentId, schoolId)
                .orElseGet(() -> {
                    studentRepository.findById(studentId).ifPresent(s -> {
                        if (s.getSchool() == null || !s.getSchool().getId().equals(schoolId)) {
                            throw new TenantAccessException("Student does not belong to this school");
                        }
                    });
                    throw new ResourceNotFoundException("Student not found");
                });

        School school = student.getSchool();
        CalendarType calType = school != null && school.getCalendarType() != null
                ? school.getCalendarType()
                : CalendarType.ETHIOPIAN;
        int month;
        int year;
        if (calType == CalendarType.ETHIOPIAN) {
            month = com.schoolpay.util.EthiopianCalendarUtil.getCurrentEthiopianBillingMonth();
            year = com.schoolpay.util.EthiopianCalendarUtil.getCurrentEthiopianYear();
        } else {
            LocalDate now = LocalDate.now();
            month = now.getMonthValue();
            year = now.getYear();
        }
        String period = com.schoolpay.util.EthiopianCalendarUtil.formatPeriod(month, year, calType, "en");

        List<FeeType> activeFeeTypes = feeTypeRepository.findBySchoolIdAndIsActiveTrue(schoolId);
        boolean hasBus = Boolean.TRUE.equals(student.getHasBus());
        List<FeeType> relevantFeeTypes = activeFeeTypes.stream()
                .filter(ft -> hasBus || !"BUS".equalsIgnoreCase(ft.getType()))
                .collect(Collectors.toList());

        List<Payment> payments = paymentRepository.findByStudentIdAndMonthAndYear(studentId, month, year);

        List<String> unpaidFeeNames = new ArrayList<>();
        BigDecimal totalOutstanding = BigDecimal.ZERO;

        for (FeeType ft : relevantFeeTypes) {
            boolean isPaid = payments.stream()
                    .anyMatch(p -> "PAID".equalsIgnoreCase(p.getStatus())
                            && p.getFeeType() != null
                            && p.getFeeType().getId().equals(ft.getId()));
            if (!isPaid) {
                unpaidFeeNames.add(ft.getName());
                totalOutstanding = totalOutstanding.add(ft.getAmount() != null ? ft.getAmount() : BigDecimal.ZERO);
            }
        }

        if (unpaidFeeNames.isEmpty()) {
            throw new RuntimeException("Student has no outstanding fees");
        }

        if (student.getParent() == null || student.getParent().getPhone() == null || student.getParent().getPhone().trim().isEmpty()) {
            throw new RuntimeException("Student has no linked parent account");
        }

        String feeTypesStr = String.join(", ", unpaidFeeNames);
        sendPaymentReminder(student.getParent().getPhone(), student.getFullName(), feeTypesStr, totalOutstanding, period);

        return "Reminder sent to parent (" + student.getParent().getPhone() + ")";
    }
}
