package com.schoolpay.service;

import com.schoolpay.annotation.CrossTenantAccess;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import java.util.concurrent.atomic.AtomicBoolean;

@Component
@CrossTenantAccess(reason = "Enumerate school IDs only. Each receipt job is claimed in a school-scoped transaction.")
@RequiredArgsConstructor
@Slf4j
public class ReceiptNoticeWorker {
    private final JdbcTemplate db;
    private final ReceiptNoticeStore store;
    private final NotificationService notifications;
    private final AtomicBoolean active = new AtomicBoolean();

    @Scheduled(initialDelayString="${receipt.notices.delay-ms:30000}",fixedDelayString="${receipt.notices.delay-ms:30000}")
    @Async
    public void drain() {
        if (!active.compareAndSet(false,true)) return;
        try {
            for (Long school : db.queryForList("select id from schools order by id", Long.class)) {
                try {
                    for (int i=0; i<10; i++) {
                        var jobs = store.claim(school);
                        if (jobs.isEmpty()) break;
                        var job = jobs.get(0);
                        var result = job.phone() == null || job.phone().isBlank()
                                ? NotificationService.Dispatch.UNCERTAIN
                                : notifications.receiptNotice(job.phone(), "am".equalsIgnoreCase(job.language()));
                        store.finish(school,job,result);
                    }
                } catch (RuntimeException e) {
                    log.error("Receipt worker interrupted for school {} ({})",school,e.getClass().getSimpleName());
                }
            }
        } finally { active.set(false); }
    }
}
