package com.schoolpay.service;

import com.schoolpay.annotation.CrossTenantAccess;
import com.schoolpay.fee.DueDateCalculator;
import com.schoolpay.model.School;
import com.schoolpay.model.SchoolPaymentSettings;
import com.schoolpay.model.StudentCharge;
import com.schoolpay.repository.SchoolPaymentSettingsRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentChargeRepository;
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
    private final JdbcTemplate jdbcTemplate;

    @Scheduled(cron = "0 30 7 * * *", zone = "Africa/Addis_Ababa")
    @Transactional
    public void runDailyPreDueReminderJob() {
        Boolean lockAcquired = jdbcTemplate.queryForObject(
                "SELECT pg_try_advisory_xact_lock(?)", Boolean.class, PRE_DUE_REMINDER_LOCK_KEY);

        if (!Boolean.TRUE.equals(lockAcquired)) {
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

            int totalSent = 0;
            for (School school : schools) {
                try {
                    TenantContext.setCurrentSchoolId(school.getId());
                    MDC.put("schoolId", String.valueOf(school.getId()));
                    totalSent += processPreDueRemindersForSchool(school.getId(), today);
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
        }
    }

    @Transactional
    public int processPreDueRemindersForSchool(Long schoolId, LocalDate today) {
        SchoolPaymentSettings settings = schoolPaymentSettingsRepository.findBySchoolId(schoolId).orElse(null);
        if (settings == null
                || !Boolean.TRUE.equals(settings.getDueDatesEnabled())
                || settings.getReminderDaysBeforeDue() == null
                || settings.getReminderDaysBeforeDue() <= 0) {
            return 0;
        }

        LocalDate targetDueDate = today.plusDays(settings.getReminderDaysBeforeDue());
        List<StudentCharge> dueCharges = studentChargeRepository.findChargesDueForReminder(schoolId, targetDueDate);

        int sentCount = 0;
        for (StudentCharge charge : dueCharges) {
            if (charge.getStudent() == null || charge.getStudent().getParentPhone() == null) {
                continue;
            }

            try {
                String parentPhone = charge.getStudent().getParentPhone();
                String studentName = charge.getStudent().getFullName();
                String feeName = charge.getFeeType() != null ? charge.getFeeType().getName() : "School Fee";
                java.math.BigDecimal balance = charge.getAmountDue().subtract(charge.getAmountPaid());

                if (balance.compareTo(java.math.BigDecimal.ZERO) > 0) {
                    if (notificationService != null) {
                        String period = charge.getMonth() + "/" + charge.getYear();
                        notificationService.sendPaymentReminder(parentPhone, studentName, feeName, balance, period);
                    }
                    charge.setReminderSentAt(LocalDateTime.now());
                    studentChargeRepository.save(charge);
                    sentCount++;
                }
            } catch (Exception e) {
                log.warn("Failed to send pre-due reminder for charge ID {}: {}", charge.getId(), e.getMessage());
            }
        }

        return sentCount;
    }
}
