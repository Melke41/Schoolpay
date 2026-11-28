package com.schoolpay.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.SchedulingConfigurer;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.scheduling.config.ScheduledTaskRegistrar;

/**
 * Configures a bounded multi-threaded scheduler pool so overlapping cron jobs
 * (e.g., 5-minute pending-payment expiry and daily SMS/reconciliation runs)
 * do not serialize behind Spring Boot's single default scheduler thread.
 */
@Configuration
@Slf4j
public class SchedulerConfig implements SchedulingConfigurer {

    @Override
    public void configureTasks(ScheduledTaskRegistrar taskRegistrar) {
        ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();
        scheduler.setPoolSize(4);
        scheduler.setThreadNamePrefix("SchoolPay-Sched-");
        scheduler.setWaitForTasksToCompleteOnShutdown(true);
        scheduler.setAwaitTerminationSeconds(30);
        scheduler.setErrorHandler(t ->
                log.error("Unhandled exception in scheduled task: {}", t.getMessage(), t));
        scheduler.initialize();
        taskRegistrar.setTaskScheduler(scheduler);
    }
}
