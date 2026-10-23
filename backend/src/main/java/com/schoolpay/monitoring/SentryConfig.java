package com.schoolpay.monitoring;

import org.springframework.context.annotation.Configuration;

@Configuration
public class SentryConfig {
    // SentryEventScrubber is automatically registered as the Sentry BeforeSendCallback component
}
