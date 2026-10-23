package com.schoolpay.monitoring;

import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.slf4j.MDC;
import org.springframework.stereotype.Component;

import java.util.UUID;

/**
 * Aspect for scheduled jobs.
 * Ensures:
 * 1. Every scheduled job execution gets its own unique jobRunId and jobName in MDC.
 * 2. On job failure, records operational metric scheduled_job_failed tagged by job name.
 * 3. Clears MDC cleanly in finally, preventing thread-local leaks between pooled threads.
 */
@Aspect
@Component
public class ScheduledJobTracingAspect {

    private final SchoolPayMetrics metrics;

    public ScheduledJobTracingAspect(SchoolPayMetrics metrics) {
        this.metrics = metrics;
    }

    @Around("@annotation(org.springframework.scheduling.annotation.Scheduled)")
    public Object traceScheduledJob(ProceedingJoinPoint joinPoint) throws Throwable {
        String jobName = joinPoint.getSignature().getName();
        String jobRunId = UUID.randomUUID().toString();

        MDC.put("jobName", jobName);
        MDC.put("jobRunId", jobRunId);

        try {
            return joinPoint.proceed();
        } catch (Throwable t) {
            metrics.recordScheduledJobFailed(jobName);
            throw t;
        } finally {
            MDC.remove("jobName");
            MDC.remove("jobRunId");
            MDC.clear();
        }
    }
}
