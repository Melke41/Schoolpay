package com.schoolpay.config;

import com.schoolpay.util.TenantContext;
import lombok.extern.slf4j.Slf4j;
import org.springframework.aop.interceptor.AsyncUncaughtExceptionHandler;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.task.TaskDecorator;
import org.springframework.scheduling.annotation.AsyncConfigurer;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.concurrent.Executor;
import java.util.concurrent.ThreadPoolExecutor;

@Configuration
@Slf4j
public class AsyncConfig implements AsyncConfigurer {

    @Bean(name = "taskExecutor")
    @Override
    public Executor getAsyncExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(5);
        executor.setMaxPoolSize(20);
        executor.setQueueCapacity(500);
        executor.setThreadNamePrefix("SchoolPay-Async-");
        executor.setTaskDecorator(new ContextCopyingTaskDecorator());
        executor.setRejectedExecutionHandler(new ThreadPoolExecutor.CallerRunsPolicy());
        executor.setWaitForTasksToCompleteOnShutdown(true);
        executor.setAwaitTerminationSeconds(30);
        executor.initialize();
        return executor;
    }

    @Override
    public AsyncUncaughtExceptionHandler getAsyncUncaughtExceptionHandler() {
        return (ex, method, params) ->
                log.error("Uncaught exception in @Async method {}.{}: {}",
                        method.getDeclaringClass().getSimpleName(), method.getName(), ex.getMessage(), ex);
    }

    public static class ContextCopyingTaskDecorator implements TaskDecorator {
        @Override
        public Runnable decorate(Runnable runnable) {
            Long capturedSchoolId = TenantContext.getCurrentSchoolId();
            SecurityContext capturedSecurityContext = SecurityContextHolder.getContext();
            java.util.Map<String, String> capturedMdcContext = org.slf4j.MDC.getCopyOfContextMap();

            return () -> {
                try {
                    if (capturedSchoolId != null) {
                        TenantContext.setCurrentSchoolId(capturedSchoolId);
                    } else {
                        log.debug("Async task executed without tenant context");
                    }

                    if (capturedSecurityContext != null && capturedSecurityContext.getAuthentication() != null) {
                        SecurityContextHolder.setContext(capturedSecurityContext);
                    }

                    if (capturedMdcContext != null) {
                        org.slf4j.MDC.setContextMap(capturedMdcContext);
                    }

                    runnable.run();
                } finally {
                    TenantContext.clear();
                    SecurityContextHolder.clearContext();
                    org.slf4j.MDC.clear();
                }
            };
        }
    }
}
