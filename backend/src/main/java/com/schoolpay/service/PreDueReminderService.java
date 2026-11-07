package com.schoolpay.service;

import com.schoolpay.annotation.CrossTenantAccess;
import com.schoolpay.fee.DueDateCalculator;
import com.schoolpay.model.CalendarType;
import com.schoolpay.model.School;
import com.schoolpay.model.SchoolPaymentSettings;
import com.schoolpay.model.StudentCharge;
import com.schoolpay.repository.SchoolPaymentSettingsRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentChargeRepository;
import com.schoolpay.util.EthiopianCalendarUtil;
import com.schoolpay.util.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
@CrossTenantAccess(reason = "Scheduled pre-due payment reminder job evaluates across multiple schools")
public class PreDueReminderService {

    private static final long PRE_DUE_REMINDER_LOCK_KEY = 7429183744L;

    private final StudentChargeRepository studentChargeRepository;
    private final SchoolPaymentSettingsRepository schoolPaymentSettingsRepository;
    private final SchoolRepository schoolRepository;
    private final NotificationService notificationService;
    private final AdvisoryLockService advisoryLockService;
    private final org.springframework.transaction.PlatformTransactionManager transactionManager;

    @Scheduled(cron = "0 30 7 * * *", zone = "Africa/Addis_Ababa")
    public void runDailyPreDueReminderJob() {
        boolean lockAcquired = advisoryLockService.tryLock(PRE_DUE_REMINDER_LOCK_KEY);

        if (!lockAcquired) {
            log.info("Another instance is running the pre-due reminder job. Skipping.");
            return;
        }

        String jobRunId = UUID.randomUUID().toString();
        MDC.put("jobRunId", jobRunId);
        try {
            LocalDate today = DueDateCalculator.getTodayInAddis();
            log.info("Starting daily pre-due reminder job {} on {}", jobRunId, today);

            List<School> schools = schoolRepository.findAll().stream()
                    .filter(s -> "ACTIVE".equalsIgnoreCase(s.getSubscriptionStatus()) || "TRIAL".equalsIgnoreCase(s.getSubscriptionStatus()))
                    .collect(Collectors.toList());

            org.springframework.transaction.support.TransactionTemplate txTemplate =
                    new org.springframework.transaction.support.TransactionTemplate(transactionManager);
            txTemplate.setPropagationBehavior(org.springframework.transaction.TransactionDefinition.PROPAGATION_REQUIRES_NEW);

            int totalSent = 0;
            for (School school : schools) {
                try {
                    TenantContext.setCurrentSchoolId(school.getId());
                    MDC.put("schoolId", String.valueOf(school.getId()));
                    int sent = processPreDueRemindersForSchool(school.getId(), today);
                    totalSent += sent;
                } catch (Exception e) {
                    log.error("Failed to process pre-due reminders for school {}: {}", school.getId(), e.getMessage(), e);
                } finally {
                    TenantContext.clear();
                    MDC.remove("schoolId");
                }
            }

            log.info("Completed daily pre-due reminder job {}: sent {} reminders", jobRunId, totalSent);
        } finally {
            MDC.remove("jobRunId");
            advisoryLockService.unlock(PRE_DUE_REMINDER_LOCK_KEY);
        }
    }

    public int processPreDueRemindersForSchool(Long schoolId, LocalDate today) {
        SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId).orElse(null);
        if (settings == null
                || !Boolean.TRUE.equals(settings.getDueDatesEnabled())
                || settings.getReminderDaysBeforeDue() == null
                || settings.getReminderDaysBeforeDue() <= 0) {
            return 0;
        }

        LocalDate targetDueDate = today.plusDays(settings.getReminderDaysBeforeDue());
        
        org.springframework.transaction.support.TransactionTemplate txTemplate =
                new org.springframework.transaction.support.TransactionTemplate(transactionManager);
        txTemplate.setPropagationBehavior(org.springframework.transaction.TransactionDefinition.PROPAGATION_REQUIRES_NEW);

        // Step 1: Collect eligible charges and mark reminderSentAt in DB transaction
        List<ReminderNotice> notices = txTemplate.execute(status -> {
            List<StudentCharge> dueCharges = studentChargeRepository.findChargesDueForReminder(schoolId, targetDueDate);
            List<ReminderNotice> list = new ArrayList<>();
            LocalDateTime now = LocalDateTime.now();

            for (StudentCharge charge : dueCharges) {
                if (charge.getStudent() == null || charge.getStudent().getParentPhone() == null) {
                    continue;
                }
                java.math.BigDecimal balance = charge.getAmountDue().subtract(charge.getAmountPaid());
                if (balance.compareTo(java.math.BigDecimal.ZERO) > 0) {
                    String parentPhone = charge.getStudent().getParentPhone();
                    String studentName = charge.getStudent().getFullName();
                    String feeName = charge.getFeeType() != null ? charge.getFeeType().getName() : "School Fee";
                    CalendarType calType = charge.getSchool() != null && charge.getSchool().getCalendarType() != null
                            ? charge.getSchool().getCalendarType()
                            : CalendarType.ETHIOPIAN;
                    String period = EthiopianCalendarUtil.formatPeriod(charge.getMonth(), charge.getYear(), calType, "en");

                    charge.setReminderSentAt(now);
                    studentChargeRepository.save(charge);

                    list.add(new ReminderNotice(parentPhone, studentName, feeName, balance, period));
                }
            }
            return list;
        });

        if (notices == null || notices.isEmpty()) {
            return 0;
        }

        // Step 2: Send SMS AFTER transaction commit (zero network latency inside DB transaction)
        int sentCount = 0;
        for (ReminderNotice notice : notices) {
            try {
                if (notificationService != null) {
                    notificationService.sendPaymentReminder(
                            notice.parentPhone, notice.studentName, notice.feeName, notice.balance, notice.period);
                }
                sentCount++;
            } catch (Exception e) {
                log.warn("Failed to dispatch SMS pre-due reminder: {}", e.getMessage());
            }
        }

        return sentCount;
    }

    private record ReminderNotice(
            String parentPhone,
            String studentName,
            String feeName,
            java.math.BigDecimal balance,
            String period
    ) {}
}
