package com.schoolpay.monitoring;

import com.schoolpay.config.AsyncConfig;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.Signature;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;

import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class MdcContextPropagationTest {

    private AsyncConfig.ContextCopyingTaskDecorator decorator;

    @BeforeEach
    void setUp() {
        decorator = new AsyncConfig.ContextCopyingTaskDecorator();
        MDC.clear();
    }

    @AfterEach
    void tearDown() {
        MDC.clear();
    }

    @Test
    @DisplayName("Async TaskDecorator propagates MDC to worker thread and cleans up on completion")
    void testMdcPropagationToAsyncWorker() throws Exception {
        MDC.put("requestId", "req-xyz-987");
        MDC.put("schoolId", "42");
        MDC.put("userId", "101");
        MDC.put("role", "SUPER_ADMIN");

        AtomicReference<String> capturedRequestId = new AtomicReference<>();
        AtomicReference<String> capturedSchoolId = new AtomicReference<>();
        AtomicReference<String> capturedRole = new AtomicReference<>();

        Runnable task = () -> {
            capturedRequestId.set(MDC.get("requestId"));
            capturedSchoolId.set(MDC.get("schoolId"));
            capturedRole.set(MDC.get("role"));
        };

        Runnable decorated = decorator.decorate(task);

        // Run on separate single-threaded executor
        ExecutorService singleThreadExecutor = Executors.newSingleThreadExecutor();
        try {
            singleThreadExecutor.submit(decorated).get(5, TimeUnit.SECONDS);

            assertEquals("req-xyz-987", capturedRequestId.get());
            assertEquals("42", capturedSchoolId.get());
            assertEquals("SUPER_ADMIN", capturedRole.get());

            // Check that worker thread has clean MDC after task finishes
            AtomicReference<String> threadMdcAfterTask = new AtomicReference<>();
            singleThreadExecutor.submit(() -> threadMdcAfterTask.set(MDC.get("requestId"))).get(5, TimeUnit.SECONDS);
            assertNull(threadMdcAfterTask.get(), "MDC must not leak on pooled worker thread after execution");
        } finally {
            singleThreadExecutor.shutdownNow();
        }
    }

    @Test
    @DisplayName("ScheduledJobTracingAspect injects jobName and unique jobRunId, and cleans up MDC")
    void testScheduledJobTracingAspectSetsAndCleansMdc() throws Throwable {
        SimpleMeterRegistry meterRegistry = new SimpleMeterRegistry();
        SchoolPayMetrics metrics = new SchoolPayMetrics(meterRegistry);
        ScheduledJobTracingAspect aspect = new ScheduledJobTracingAspect(metrics);

        ProceedingJoinPoint pjp = mock(ProceedingJoinPoint.class);
        Signature signature = mock(Signature.class);
        when(signature.getName()).thenReturn("expireStalePendingPayments");
        when(pjp.getSignature()).thenReturn(signature);

        AtomicReference<String> capturedJobName = new AtomicReference<>();
        AtomicReference<String> capturedJobRunId = new AtomicReference<>();

        when(pjp.proceed()).thenAnswer(invocation -> {
            capturedJobName.set(MDC.get("jobName"));
            capturedJobRunId.set(MDC.get("jobRunId"));
            return null;
        });

        aspect.traceScheduledJob(pjp);

        assertEquals("expireStalePendingPayments", capturedJobName.get());
        assertNotNull(capturedJobRunId.get());
        assertFalse(capturedJobRunId.get().isBlank());

        // Verify MDC cleaned after job completes
        assertNull(MDC.get("jobName"), "jobName must be removed from MDC after execution");
        assertNull(MDC.get("jobRunId"), "jobRunId must be removed from MDC after execution");
    }
}
