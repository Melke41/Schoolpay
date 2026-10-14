package com.schoolpay.security;

import com.schoolpay.AuditLogServiceTest;
import com.schoolpay.RateLimitServiceTest;
import com.schoolpay.RefreshTokenServiceTest;
import org.junit.platform.suite.api.SelectClasses;
import org.junit.platform.suite.api.Suite;

@Suite
@SelectClasses({
    SqlInjectionAuditTest.class,
    OwaspComplianceTest.class,
    RefreshTokenServiceTest.class,
    RateLimitServiceTest.class,
    AuditLogServiceTest.class
})
public class SecurityTestSuite {
    // Runs all security tests together
}
