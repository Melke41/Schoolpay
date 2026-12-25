package com.schoolpay.monitoring;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@RequiredArgsConstructor
public class IncidentMonitor {
    private final JdbcTemplate db;

    @Scheduled(initialDelay = 60000, fixedDelay = 60000)
    @Transactional
    public void scan() {
        lock();
        // A resolved batch stays closed until a later observation supplies new evidence.
        db.update("""
            with signals(signal,severity,affected,marker) as (
                select 'FAILED_LOGINS','HIGH',count(*),max(id)::text from login_attempts
                    where not success and attempted_at > localtimestamp - interval '15 minutes'
                    having count(*) >= 10
                union all select 'RECEIPT_FAILURES','HIGH',count(*),max(updated_at)::text from receipt_notices
                    where state in ('FAILED','UNCERTAIN')
                union all select 'PAYMENT_REVIEWS','HIGH',count(*),max(id)::text from payment_review_queue
                    where status='OPEN'
                union all select 'RECONCILIATION_FAILURE','CRITICAL',count(*),max(id)::text from reconciliation_runs
                    where status='FAILED' and started_at > localtimestamp - interval '24 hours'
                union all select 'JOURNAL_MISMATCH','CRITICAL',journal_mismatch_count,id::text
                    from (select id,journal_mismatch_count from reconciliation_runs
                          where journal_mismatch_count is not null order by id desc limit 1) latest
            )
            insert into operations_incidents(signal,severity,affected,source_marker)
            select s.signal,s.severity,s.affected,s.marker from signals s
            where s.affected>0 and not exists (
                select 1 from operations_incidents i where i.signal=s.signal and i.resolved_at is not null
                and i.source_marker=s.marker)
            on conflict (signal) where resolved_at is null do update
                set affected=excluded.affected, source_marker=excluded.source_marker,last_seen=clock_timestamp()
            """);
    }

    // Serialize resolution with manual and scheduled scans across application instances.
    public void lock() {
        db.execute("select pg_advisory_xact_lock(31874011)");
    }
}
