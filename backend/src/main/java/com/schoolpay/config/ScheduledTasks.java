package com.schoolpay.config;

import com.schoolpay.model.Admin;
import com.schoolpay.model.School;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.repository.RefreshTokenRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.service.AdvisoryLockService;
import com.schoolpay.service.NotificationCenterService;
import com.schoolpay.service.NotificationService;
import com.schoolpay.service.RateLimitService;
import com.schoolpay.service.ReportService;
import com.schoolpay.service.SubscriptionService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

@Component
@Slf4j
public class ScheduledTasks {

    @Autowired
    private SubscriptionService subscriptionService;

    @Autowired(required = false)
    private ReportService reportService;

    @Autowired(required = false)
    private SchoolRepository schoolRepository;

    @Autowired(required = false)
    private AdminRepository adminRepository;

    @Autowired(required = false)
    private NotificationCenterService notificationCenterService;

    @Autowired(required = false)
    private NotificationService notificationService;

    @Autowired(required = false)
    private RefreshTokenRepository refreshTokenRepository;

    @Autowired
    private org.springframework.jdbc.core.JdbcTemplate db;

    @Autowired(required = false)
    private RateLimitService rateLimitService;

    @Autowired(required = false)
    private com.schoolpay.service.ReconciliationService reconciliationService;

    @Autowired(required = false)
    private com.schoolpay.service.PendingPaymentExpiryService pendingPaymentExpiryService;

    @Autowired(required = false)
    private AdvisoryLockService advisoryLockService;

    @Value("${reports.auto-generate:true}")
    private boolean reportsAutoGenerate = true;

    @Value("${reports.notify-admins:true}")
    private boolean reportsNotifyAdmins = true;

    private boolean acquireXactLockOrSkip(long lockId, String jobName) {
        if (advisoryLockService != null && !advisoryLockService.tryXactLock(lockId)) {
            log.info("Skipping {} — advisory lock {} held by another instance or unavailable", jobName, lockId);
            return false;
        }
        return true;
    }

    // Daily payment reconciliation at 02:30 AM Africa/Addis_Ababa
    @Scheduled(cron = "0 30 2 * * *", zone = "Africa/Addis_Ababa")
    public void runDailyPaymentReconciliation() {
        log.info("Starting scheduled daily payment reconciliation...");
        if (reconciliationService != null) {
            reconciliationService.executeReconciliation();
        }
    }

    // Pending payment expiry job every 5 minutes (checks gateway status before expiring)
    @Scheduled(cron = "0 */5 * * * *")
    public void expireStalePendingPayments() {
        if (pendingPaymentExpiryService != null) {
            pendingPaymentExpiryService.expireStalePendingPayments();
        }
    }

    // Reconcile PENDING Chapa payments older than configured threshold every 10 minutes
    @Scheduled(cron = "0 */10 * * * *")
    public void reconcilePendingChapaPayments() {
        if (reconciliationService != null) {
            reconciliationService.reconcilePendingChapaPayments();
        }
    }

    // Clean up expired refresh tokens daily
    @Scheduled(cron = "0 0 2 * * *", zone = "UTC")
    @Transactional
    public void cleanupExpiredTokens() {
        if (!acquireXactLockOrSkip(AdvisoryLockService.TOKEN_CLEANUP_LOCK_ID, "cleanupExpiredTokens")) return;
        log.info("Cleaning up expired refresh tokens...");
        if (refreshTokenRepository != null) {
            refreshTokenRepository.deleteExpiredSessions();
        }
        db.update("delete from guardian_recovery where expires_at <= now()");
        db.update("delete from factor_replacement where expires_at <= now()");
        log.info("Expired sessions and recovery material cleaned up");
    }

    // Clean up old login attempts daily at 3 AM UTC
    @Scheduled(cron = "0 0 3 * * *", zone = "UTC")
    @Transactional
    public void cleanupLoginAttempts() {
        if (!acquireXactLockOrSkip(AdvisoryLockService.LOGIN_CLEANUP_LOCK_ID, "cleanupLoginAttempts")) return;
        log.info("Cleaning up old login attempt records...");
        if (rateLimitService != null) {
            rateLimitService.cleanupOldData();
        }
        log.info("Login attempt cleanup complete");
    }

    // Run every day at 9:00 AM Ethiopia time (UTC+3 -> 6:00 AM UTC)
    @Scheduled(cron = "0 0 6 * * *", zone = "UTC")
    @Transactional
    public void checkOverdueSubscriptions() {
        if (!acquireXactLockOrSkip(AdvisoryLockService.OVERDUE_SUBS_LOCK_ID, "checkOverdueSubscriptions")) return;
        log.info("Running overdue subscription check...");
        int updated = subscriptionService.checkAndUpdateOverdue();
        log.info("Updated {} subscriptions to OVERDUE", updated);
    }

    // Issue missing invoices daily after trials at 8:00 AM Ethiopia time (UTC+3 -> 5:00 AM UTC)
    @Scheduled(cron = "0 0 5 * * *", zone = "UTC")
    @Transactional
    public void generateMonthlySubscriptions() {
        if (!acquireXactLockOrSkip(AdvisoryLockService.MONTHLY_SUBS_LOCK_ID, "generateMonthlySubscriptions")) return;
        LocalDate now = com.schoolpay.fee.DueDateCalculator.getTodayInAddis();
        int generated = subscriptionService.generateMonthlySubscriptionsForAllSchools(
                now.getMonthValue(), now.getYear());
        log.info("Generated {} subscription records", generated);
    }

    // Run every day at 9:00 AM Ethiopia time (UTC+3 -> 6:00 AM UTC)
    // Check for subscriptions expiring in 7 days
    @Scheduled(cron = "0 0 6 * * *", zone = "UTC")
    @Transactional
    public void checkExpiringSubscriptions() {
        if (!acquireXactLockOrSkip(AdvisoryLockService.EXPIRING_SUBS_LOCK_ID, "checkExpiringSubscriptions")) return;
        if (schoolRepository == null) return;
        LocalDate warningDate = LocalDate.now().plusDays(7);
        log.info("Checking schools expiring on {}...", warningDate);

        List<School> expiringSchools = schoolRepository.findBySubscriptionEndDate(warningDate);

        for (School school : expiringSchools) {
            try {
                com.schoolpay.util.TenantContext.setCurrentSchoolId(school.getId());
                if ("TERMINATED".equalsIgnoreCase(school.getSubscriptionStatus()) ||
                        "INACTIVE".equalsIgnoreCase(school.getSubscriptionStatus())) {
                    continue;
                }

                // Create in-app notification
                if (notificationCenterService != null) {
                    try {
                        notificationCenterService.createNotification(
                                school.getId(),
                                "SUBSCRIPTION_EXPIRING",
                                "Subscription Expiring Soon",
                                "Your SchoolPay subscription expires on " +
                                        warningDate.format(DateTimeFormatter.ofPattern("MMMM d, yyyy")) +
                                        ". Please renew to avoid service interruption.",
                                null,
                                "SUBSCRIPTION"
                        );
                    } catch (Exception e) {
                        log.error("Failed to create expiry notification: {}", e.getMessage());
                    }
                }

                // Send SMS to school admin if enabled
                if (reportsNotifyAdmins && adminRepository != null && notificationService != null) {
                    try {
                        List<Admin> admins = adminRepository.findBySchoolId(school.getId());
                        for (Admin admin : admins) {
                            if (admin.getPhone() != null) {
                                notificationService.sendSms(
                                        admin.getPhone(),
                                        "SchoolPay: Your subscription expires on " + warningDate + ". Contact us to renew.",
                                        "subscription_warning"
                                );
                            }
                        }
                    } catch (Exception e) {
                        log.error("Failed to send expiry SMS: {}", e.getMessage());
                    }
                }

                log.info("Expiry warning sent for school: {}", school.getName());
            } finally {
                com.schoolpay.util.TenantContext.clear();
            }
        }
    }

    // Run on 1st of every month at 7:00 AM Ethiopia time (UTC+3 -> 4:00 AM UTC)
    // Generates previous month's summary notification
    @Scheduled(cron = "0 0 4 1 * *", zone = "UTC")
    @Transactional
    public void generateMonthlyReports() {
        if (!reportsAutoGenerate) {
            log.info("Monthly report auto-generation disabled (reports.auto-generate=false)");
            return;
        }
        if (!acquireXactLockOrSkip(AdvisoryLockService.MONTHLY_REPORTS_LOCK_ID, "generateMonthlyReports")) return;
        LocalDate lastMonth = LocalDate.now().minusMonths(1);
        Integer month = lastMonth.getMonthValue();
        Integer year = lastMonth.getYear();
        String monthName = lastMonth.getMonth()
                .getDisplayName(TextStyle.FULL, Locale.ENGLISH);

        log.info("Generating monthly reports for {}/{}", month, year);

        if (schoolRepository == null) return;
        List<School> activeSchools = schoolRepository
                .findBySubscriptionStatusIn(
                        Arrays.asList("ACTIVE", "TRIAL"));

        for (School school : activeSchools) {
            try {
                com.schoolpay.util.TenantContext.setCurrentSchoolId(school.getId());

                // Create in-app notification for school admins
                if (notificationCenterService != null) {
                    notificationCenterService.createNotification(
                            school.getId(),
                            "REMINDER_SENT",
                            "Monthly Report Ready",
                            String.format(
                                    "%s %d payment report is ready. " +
                                    "Download it from Reports page.",
                                    monthName, year),
                            null,
                            "REPORT"
                    );
                }

                // Send SMS to school admin if enabled
                if (reportsNotifyAdmins && adminRepository != null && notificationService != null) {
                    List<Admin> admins = adminRepository
                            .findBySchoolId(school.getId());
                    for (Admin admin : admins) {
                        if (admin.getPhone() != null) {
                            notificationService.sendSms(
                                    admin.getPhone(),
                                    String.format(
                                            "SchoolPay: Your %s %d payment " +
                                            "report is ready. Login to " +
                                            "SchoolPay to download it.",
                                            monthName, year),
                                    "monthly_report_ready"
                            );
                        }
                    }
                }

                log.info("Monthly report notification sent for school: {}", school.getName());

            } catch (Exception e) {
                log.error("Failed to notify school {} for monthly report: {}",
                        school.getName(), e.getMessage());
            } finally {
                com.schoolpay.util.TenantContext.clear();
            }
        }
    }
}
