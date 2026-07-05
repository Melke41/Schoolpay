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
}
