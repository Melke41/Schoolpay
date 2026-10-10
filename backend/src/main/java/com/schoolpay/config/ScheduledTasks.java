package com.schoolpay.config;

import com.schoolpay.service.SubscriptionService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDate;

@Component
@Slf4j
public class ScheduledTasks {

    @Autowired
    private SubscriptionService subscriptionService;

    // Run every day at 9:00 AM Ethiopia time (UTC+3 -> 6:00 AM UTC)
    @Scheduled(cron = "0 0 6 * * *", zone = "UTC")
    public void checkOverdueSubscriptions() {
        log.info("Running overdue subscription check...");
        int updated = subscriptionService.checkAndUpdateOverdue();
        log.info("Updated {} subscriptions to OVERDUE", updated);
    }

    // Run on 1st of every month at 8:00 AM Ethiopia time (UTC+3 -> 5:00 AM UTC)
    @Scheduled(cron = "0 0 5 1 * *", zone = "UTC")
    public void generateMonthlySubscriptions() {
        LocalDate now = LocalDate.now();
        log.info("Generating subscriptions for {}/{}", now.getMonthValue(), now.getYear());
        int generated = subscriptionService.generateMonthlySubscriptionsForAllSchools(
                now.getMonthValue(),
                now.getYear(),
                new BigDecimal("1500.00") // default ETB 1500/month
        );
        log.info("Generated {} subscription records", generated);
    }
}
