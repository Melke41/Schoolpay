package com.schoolpay.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.util.concurrent.ConcurrentHashMap;

@Component
@RequiredArgsConstructor
@Slf4j
public class AdvisoryLockService {

    private final DataSource dataSource;
    private final org.springframework.jdbc.core.JdbcTemplate jdbcTemplate;
    private final ConcurrentHashMap<Long, Connection> heldLocks = new ConcurrentHashMap<>();

    public static final long RECONCILIATION_LOCK_ID = 987654321L;
    public static final long EXPIRY_JOB_LOCK_ID = 987654322L;
    public static final long MONTHLY_CHARGE_JOB_LOCK_ID = 7429183742L;
    public static final long LATE_FEE_JOB_LOCK_ID = 7429183743L;
    public static final long PRE_DUE_REMINDER_LOCK_ID = 7429183744L;
    public static final long MONTHLY_REPORTS_LOCK_ID = 7429183745L;
    public static final long EXPIRING_SUBS_LOCK_ID = 7429183746L;
    public static final long OVERDUE_SUBS_LOCK_ID = 7429183747L;
    public static final long MONTHLY_SUBS_LOCK_ID = 7429183748L;
    public static final long TOKEN_CLEANUP_LOCK_ID = 7429183749L;
    public static final long LOGIN_CLEANUP_LOCK_ID = 7429183750L;

    /**
     * Attempts to acquire a transaction-scoped PostgreSQL advisory lock.
     * MUST be called within an active @Transactional boundary.
     * The lock is automatically released by PostgreSQL when the transaction finishes (commit or rollback).
     */
    public boolean tryXactLock(long lockId) {
        try {
            Boolean locked = jdbcTemplate.queryForObject("SELECT pg_try_advisory_xact_lock(?)", Boolean.class, lockId);
            return Boolean.TRUE.equals(locked);
        } catch (Exception e) {
            log.error("Advisory xact lock {} failed (fail-closed, skipping execution): {}", lockId, e.getMessage());
            return false;
        }
    }

    /**
     * Attempts to acquire a PostgreSQL advisory lock on a dedicated connection.
     * Keeps the connection held while locked so that other transactions/connections
     * will see the lock held in PostgreSQL.
     */
    public boolean tryLock(long lockId) {
        Connection conn = null;
        try {
            conn = dataSource.getConnection();
            conn.setAutoCommit(true);
            try (PreparedStatement ps = conn.prepareStatement("SELECT pg_try_advisory_lock(?)")) {
                ps.setLong(1, lockId);
                try (ResultSet rs = ps.executeQuery()) {
                    if (rs.next() && rs.getBoolean(1)) {
                        heldLocks.put(lockId, conn);
                        return true;
                    }
                }
            }
            conn.close();
            return false;
        } catch (Exception e) {
            if (conn != null) {
                try {
                    conn.close();
                } catch (Exception ignored) {}
            }
            log.error("Advisory lock {} failed (fail-closed, skipping execution): {}", lockId, e.getMessage());
            return false;
        }
    }

    /**
     * Releases the advisory lock and closes the connection back to the pool.
     */
    public void unlock(long lockId) {
        Connection conn = heldLocks.remove(lockId);
        if (conn != null) {
            try {
                try (PreparedStatement ps = conn.prepareStatement("SELECT pg_advisory_unlock(?)")) {
                    ps.setLong(1, lockId);
                    ps.execute();
                }
            } catch (Exception e) {
                log.warn("Advisory unlock exception: {}", e.getMessage());
            } finally {
                try {
                    conn.close();
                } catch (Exception ignored) {}
            }
        }
    }

    public int getHeldLocksCount() {
        return heldLocks.size();
    }
}
