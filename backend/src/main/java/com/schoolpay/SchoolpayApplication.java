package com.schoolpay;

import io.github.cdimascio.dotenv.Dotenv;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

import org.springframework.cache.annotation.EnableCaching;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@org.springframework.transaction.annotation.EnableTransactionManagement(order=0)
@EnableScheduling
@EnableAsync
@EnableCaching
public class SchoolpayApplication {

	public static void main(String[] args) {
		try {
			Dotenv dotenv = Dotenv.configure()
				.directory("./")
				.ignoreIfMissing()
				.load();
			dotenv.entries().forEach(entry -> {
				System.setProperty(entry.getKey(), entry.getValue());
			});
		} catch (Exception e) {
			// ignore or log
		}
		SpringApplication.run(SchoolpayApplication.class, args);
	}

}

