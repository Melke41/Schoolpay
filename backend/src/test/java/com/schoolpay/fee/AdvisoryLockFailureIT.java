package com.schoolpay.fee;

import com.schoolpay.AbstractPostgresIT;
import com.schoolpay.service.AdvisoryLockService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.jupiter.api.Assertions.*;

@org.springframework.context.annotation.Import(AdvisoryLockFailureIT.LockTestHelper.class)
public class AdvisoryLockFailureIT extends AbstractPostgresIT {

    @Autowired
    private LockTestHelper helper;

    @Autowired
    private AdvisoryLockService advisoryLockService;

    private static final long TEST_LOCK_ID = 8899112233L;

    @Test
    @DisplayName("Advisory xact lock is automatically released by PostgreSQL on job failure/rollback")
    void lockIsReleasedAfterJobFailure() {
        // Run a job that acquires the lock and then throws a RuntimeException
        assertThrows(RuntimeException.class, () -> helper.failingJob(TEST_LOCK_ID));

        // Immediately attempt to acquire the lock in a new transaction
        // If it were a leaked session lock, this would return false or block.
        // With pg_try_advisory_xact_lock, it must return true immediately!
        boolean acquired = helper.successfulJob(TEST_LOCK_ID);
        assertTrue(acquired, "Lock must be released and re-acquirable immediately after job failure");
    }

    @Test
    @DisplayName("Advisory xact lock provides mutual exclusion between concurrent transactions")
    void concurrentLocksProvideMutualExclusion() throws Exception {
        CountDownLatch lockAcquiredLatch = new CountDownLatch(1);
        CountDownLatch finishJobLatch = new CountDownLatch(1);
        AtomicBoolean secondAttemptAcquired = new AtomicBoolean(false);

        ExecutorService executor = Executors.newFixedThreadPool(2);

        // Thread 1: Acquires lock and holds it until unlatched
        Future<?> f1 = executor.submit(() -> {
            helper.holdingJob(TEST_LOCK_ID, lockAcquiredLatch, finishJobLatch);
        });

        // Wait until Thread 1 has acquired the lock
        assertTrue(lockAcquiredLatch.await(5, TimeUnit.SECONDS), "Thread 1 should acquire lock");

        // Thread 2: Tries to acquire lock while Thread 1 holds it
        Future<?> f2 = executor.submit(() -> {
            boolean acquired = helper.successfulJob(TEST_LOCK_ID);
            secondAttemptAcquired.set(acquired);
        });

        f2.get(5, TimeUnit.SECONDS);
        assertFalse(secondAttemptAcquired.get(), "Thread 2 must fail to acquire lock while Thread 1 holds it");

        // Release Thread 1
        finishJobLatch.countDown();
        f1.get(5, TimeUnit.SECONDS);

        // Now that Thread 1 finished, Thread 3 can acquire it
        assertTrue(helper.successfulJob(TEST_LOCK_ID), "Lock should be free after Thread 1 completes");

        executor.shutdown();
    }

    @Service
    public static class LockTestHelper {
        @Autowired
        private AdvisoryLockService advisoryLockService;

        @Transactional
        public void failingJob(long lockId) {
            boolean locked = advisoryLockService.tryXactLock(lockId);
            assertTrue(locked, "Must acquire lock initially");
            throw new RuntimeException("Simulated catastrophic job failure");
        }

        @Transactional
        public boolean successfulJob(long lockId) {
            return advisoryLockService.tryXactLock(lockId);
        }

        @Transactional
        public void holdingJob(long lockId, CountDownLatch acquiredLatch, CountDownLatch waitLatch) {
            boolean locked = advisoryLockService.tryXactLock(lockId);
            assertTrue(locked, "Must acquire lock in holding job");
            acquiredLatch.countDown();
            try {
                waitLatch.await(5, TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
    }
}
