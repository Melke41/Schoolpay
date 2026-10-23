package com.schoolpay.monitoring;

import io.sentry.IHub;
import io.sentry.Sentry;
import io.sentry.SentryOptions;
import io.sentry.spring.boot.jakarta.SentryAutoConfiguration;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import static org.assertj.core.api.Assertions.assertThat;

class SentryInitializationTest {

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(SentryAutoConfiguration.class, SentryConfig.class))
            .withBean(SentryEventScrubber.class);

    @Test
    @DisplayName("When SENTRY_DSN is blank, Sentry DSN is empty and hub is disabled")
    void whenDsnIsBlank_sentryIsDisabled() {
        contextRunner
                .withPropertyValues("sentry.dsn=")
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    if (context.containsBean("sentryOptions")) {
                        SentryOptions options = context.getBean(SentryOptions.class);
                        assertThat(options.getDsn()).isNullOrEmpty();
                        assertThat(options.isEnabled()).isFalse();
                    }
                });
    }

    @Test
    @DisplayName("When SENTRY_DSN is set, Sentry initializes with the configured DSN")
    void whenDsnIsSet_sentryInitializes() {
        String testDsn = "https://fakekey@o123456.ingest.sentry.io/123456";
        contextRunner
                .withPropertyValues("sentry.dsn=" + testDsn)
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).hasSingleBean(SentryOptions.class);
                    SentryOptions options = context.getBean(SentryOptions.class);
                    assertThat(options.getDsn()).isEqualTo(testDsn);
                    assertThat(options.isEnabled()).isTrue();
                });
    }
}
