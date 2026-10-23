package com.schoolpay;

import com.schoolpay.util.TenantContext;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class TenantContextTest {

    @Test
    void setGetClearCurrentSchoolId_shouldBehaveAsThreadLocal() {
        assertNull(TenantContext.getCurrentSchoolId());

        TenantContext.setCurrentSchoolId(42L);
        assertEquals(42L, TenantContext.getCurrentSchoolId());

        TenantContext.clear();
        assertNull(TenantContext.getCurrentSchoolId());
    }

    @Test
    void threadPoolReuse_doesNotCarryPreviousTenant() throws Exception {
        java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newSingleThreadExecutor();
        try {
            // Task 1: sets tenant and clears in finally
            java.util.concurrent.Future<?> f1 = pool.submit(() -> {
                try {
                    TenantContext.setCurrentSchoolId(100L);
                    assertEquals(100L, TenantContext.getCurrentSchoolId());
                } finally {
                    TenantContext.clear();
                }
            });
            f1.get();

            // Task 2: runs on the same reused thread, must see null
            java.util.concurrent.Future<Long> f2 = pool.submit(TenantContext::getCurrentSchoolId);
            Long tenantOnReusedThread = f2.get();

            assertNull(tenantOnReusedThread, "Reused thread in pool must not carry previous tenant");
        } finally {
            pool.shutdown();
        }
    }
}
