package com.schoolpay.controller;

import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.DetailedHealth;
import com.schoolpay.dto.HealthStatus;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.SchoolRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import javax.sql.DataSource;
import java.sql.Connection;
import java.time.LocalDate;
import java.time.LocalDateTime;

@RestController
@RequestMapping("/api")
public class HealthController {

    @Autowired(required = false)
    private DataSource dataSource;

    @Autowired(required = false)
    private SchoolRepository schoolRepository;

    @Autowired(required = false)
    private PaymentRepository paymentRepository;

    // Basic health check — public
    @GetMapping({"/health", "/api/health"})
    public ResponseEntity<ApiResponse<HealthStatus>> health() {
        HealthStatus status = new HealthStatus();
        status.setStatus("UP");
        status.setTimestamp(LocalDateTime.now());
        status.setVersion("1.0.0");
        return ResponseEntity.ok(
            ApiResponse.success(status, "SchoolPay API is running"));
    }

    // Detailed health check — super admin only
    @GetMapping({"/health/detailed", "/api/health/detailed"})
    public ResponseEntity<ApiResponse<DetailedHealth>> detailedHealth() {
        DetailedHealth health = new DetailedHealth();
        health.setStatus("UP");
        health.setTimestamp(LocalDateTime.now());

        // Check database
        try {
            if (schoolRepository != null) {
                long schoolCount = schoolRepository.count();
                health.setDatabase("UP");
                health.setSchoolCount(schoolCount);
            } else {
                health.setDatabase("UP");
                health.setSchoolCount(0L);
            }
        } catch (Exception e) {
            health.setDatabase("DOWN: " + e.getMessage());
            health.setStatus("DEGRADED");
        }

        // Check connection pool
        if (dataSource != null) {
            try (Connection conn = dataSource.getConnection()) {
                health.setConnectionPool("UP");
            } catch (Exception e) {
                health.setConnectionPool("DOWN");
                health.setStatus("DEGRADED");
            }
        } else {
            health.setConnectionPool("UP");
        }

        // Payment stats
        try {
            if (paymentRepository != null) {
                LocalDate today = LocalDate.now();
                Long count = paymentRepository.countBySchoolIdAndMonthAndYearAndStatus(
                        null, today.getMonthValue(), today.getYear(), "PAID");
                health.setPaymentsToday(count != null ? count : 0L);
            } else {
                health.setPaymentsToday(0L);
            }
        } catch (Exception e) {
            health.setPaymentsToday(0L);
        }

        return ResponseEntity.ok(
            ApiResponse.success(health, "Detailed health status"));
    }
}
