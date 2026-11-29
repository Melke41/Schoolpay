package com.schoolpay.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@ConfigurationProperties(prefix = "rate-limit")
@Getter
@Setter
public class RateLimitConfig {
    private LoginConfig login = new LoginConfig();
    private ApiConfig api = new ApiConfig();
    private RefreshConfig refresh = new RefreshConfig();
    private SchoolRegistrationConfig schoolRegistration = new SchoolRegistrationConfig();

    @Getter
    @Setter
    public static class SchoolRegistrationConfig {
        private int requests = 20;
        private int windowMinutes = 1;
    }

    @Getter
    @Setter
    public static class LoginConfig {
        private int requests = 5;
        private int windowMinutes = 15;
    }

    @Getter
    @Setter
    public static class ApiConfig {
        private int requests = 100;
        private int windowMinutes = 1;
    }

    @Getter
    @Setter
    public static class RefreshConfig {
        private int requests = 10;
        private int windowMinutes = 1;
    }
}
