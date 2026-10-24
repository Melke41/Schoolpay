package com.schoolpay.config;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.Environment;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

@SpringBootTest(classes = com.schoolpay.SchoolpayApplication.class)
public class RlsConfigPropertyTest extends com.schoolpay.AbstractPostgresIT {

    @Autowired
    private Environment environment;

    @Value("${app.rls.enabled:true}")
    private boolean rlsEnabled;

    @Test
    @DisplayName("app.rls.enabled must be explicitly configured and false by default")
    void testRlsDisabledByDefault() {
        assertEquals("false", environment.getProperty("app.rls.enabled"),
                "app.rls.enabled must be configured as false in application.properties");
        assertFalse(rlsEnabled, "app.rls.enabled must be false by default until activated according to docs/rls-activation.md");
    }
}
