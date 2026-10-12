package com.schoolpay.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@ConfigurationProperties(prefix = "reports")
@Getter
@Setter
public class ReportConfig {
    private boolean autoGenerate = true;
    private boolean notifyAdmins = true;
    private String defaultFormat = "xlsx";
}
