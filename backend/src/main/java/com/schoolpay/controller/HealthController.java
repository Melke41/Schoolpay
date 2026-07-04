package com.schoolpay.controller;

import com.schoolpay.dto.ApiResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/health")
public class HealthController {

    @GetMapping
    public ApiResponse<Void> healthCheck() {
        return ApiResponse.success(null, "SchoolPay API is running");
    }
}
