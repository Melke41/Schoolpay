package com.schoolpay.service;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class StaffPermissionsTest {
    @Test void registrarManagesStudentsOnly() {
        assertTrue(SessionPolicy.permits("REGISTRAR","PUT","/api/admin/students/23"));
        assertTrue(SessionPolicy.permits("REGISTRAR","POST","/api/admin/students"));
        assertFalse(SessionPolicy.permits("REGISTRAR","DELETE","/api/admin/students/23"));
        assertFalse(SessionPolicy.permits("REGISTRAR","GET","/api/admin/analytics"));
        assertFalse(SessionPolicy.permits("REGISTRAR","POST","/api/admin/payments/cash"));
    }

    @Test void auditorReadsReportsWithoutOperationalPowers() {
        assertTrue(SessionPolicy.permits("AUDITOR","GET","/api/admin/audit-logs"));
        assertFalse(SessionPolicy.permits("AUDITOR","POST","/api/admin/payments/cash"));
        assertFalse(SessionPolicy.permits("AUDITOR","GET","/api/admin/students"));
    }

    @Test void limitedProfilesManageOwnIdentityOnly() {
        for (String profile : new String[]{"AUDITOR","REGISTRAR"}) {
            assertTrue(SessionPolicy.permitsSecurity(profile,"POST","/api/security/identity"));
            assertTrue(SessionPolicy.permitsSecurity(profile,"DELETE","/api/security/sessions"));
            assertFalse(SessionPolicy.permitsSecurity(profile,"POST","/api/security/actions"));
        }
        assertFalse(SessionPolicy.permitsSecurity("NONE","GET","/api/security/overview"));
    }
}
