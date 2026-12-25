package com.schoolpay.config;

import com.schoolpay.repository.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

class DemoProfileTest {
    @ParameterizedTest
    @CsvSource({"dev,true,true","dev,false,false","default,true,false","staging,true,false",
            "prod,true,false","'dev,prod',true,false","'dev,staging',true,false"})
    void demoAccountsRequireExclusiveDevelopmentMode(String profiles,boolean enabled,boolean expected) {
        new ApplicationContextRunner()
                .withPropertyValues("spring.profiles.active="+profiles,"app.seed-test-data="+enabled)
                .withBean(AdminRepository.class,()->mock(AdminRepository.class))
                .withBean(SchoolRepository.class,()->mock(SchoolRepository.class))
                .withBean(FeeTypeRepository.class,()->mock(FeeTypeRepository.class))
                .withBean(StudentRepository.class,()->mock(StudentRepository.class))
                .withBean(BCryptPasswordEncoder.class,()->new BCryptPasswordEncoder())
                .withUserConfiguration(DataSeeder.class)
                .run(ctx->{
                    assertThat(ctx).hasNotFailed();
                    assertThat(ctx.getBeansOfType(DataSeeder.class)).hasSize(expected?1:0);
                });
    }
}
