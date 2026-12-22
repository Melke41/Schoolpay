package com.schoolpay.config;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.Environment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(classes = com.schoolpay.SchoolpayApplication.class)
public class RlsConfigPropertyTest extends com.schoolpay.AbstractPostgresIT {

    @Autowired
    private Environment environment;

    @Value("${app.rls.enabled:true}")
    private boolean rlsEnabled;

    @Test
    @DisplayName("app.rls.enabled must be explicitly configured and true by default")
    void testRlsEnabledByDefault() {
        assertEquals("true", environment.getProperty("app.rls.enabled"),
                "app.rls.enabled must be configured as true in application.properties");
        assertTrue(rlsEnabled, "app.rls.enabled must be true by default");
    }
}
