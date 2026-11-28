package com.schoolpay.controller;

import com.schoolpay.dto.ApiResponse;
import com.schoolpay.util.EthiopiaRegions;
import com.schoolpay.util.EthiopianCalendarUtil;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/reference")
public class ReferenceController {

    @Value("${app.rails.telebirr-enabled:true}")
    private boolean telebirrEnabled = true;

    @Value("${app.rails.cbe-enabled:true}")
    private boolean cbeEnabled = true;

    @Value("${app.rails.bank-transfer-enabled:true}")
    private boolean bankTransferEnabled = true;

    @Value("${app.maintenance-banner:}")
    private String maintenanceBanner = "";

    @Autowired
    public ReferenceController() {
    }

    public ReferenceController(
            boolean telebirrEnabled,
            boolean cbeEnabled,
            boolean bankTransferEnabled,
            String maintenanceBanner) {
        this.telebirrEnabled = telebirrEnabled;
        this.cbeEnabled = cbeEnabled;
        this.bankTransferEnabled = bankTransferEnabled;
        this.maintenanceBanner = maintenanceBanner != null ? maintenanceBanner : "";
    }

    // GET /api/reference/client-config
    // PUBLIC — no auth required
    // Returns live payment rail feature flags and optional maintenance banner
    @GetMapping("/client-config")
    public ResponseEntity<ApiResponse<ClientConfigResponse>> getClientConfig() {
        ClientConfigResponse config = ClientConfigResponse.builder()
                .telebirrEnabled(telebirrEnabled)
                .cbeEnabled(cbeEnabled)
                .bankTransferEnabled(bankTransferEnabled)
                .maintenanceBanner(maintenanceBanner != null ? maintenanceBanner : "")
                .build();
        return ResponseEntity.ok(ApiResponse.success(
                config,
                "Client configuration retrieved successfully"
        ));
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ClientConfigResponse {
        private boolean telebirrEnabled;
        private boolean cbeEnabled;
        private boolean bankTransferEnabled;
        private String maintenanceBanner;
    }

    // GET /api/reference/calendar-info
    // PUBLIC — no auth required
    // Returns current Ethiopian & Gregorian calendar reference info
    @GetMapping("/calendar-info")
    public ResponseEntity<ApiResponse<EthiopianCalendarUtil.CalendarInfo>> getCalendarInfo() {
        return ResponseEntity.ok(ApiResponse.success(
            EthiopianCalendarUtil.getCalendarInfo(),
            "Calendar reference retrieved successfully"
        ));
    }

    // GET /api/reference/regions
    // PUBLIC — no auth required
    // Returns map of region → [cities]
    @Cacheable(value = "ethiopia-regions", key = "'all-regions'")
    @GetMapping("/regions")
    public ResponseEntity<ApiResponse<Map<String, List<String>>>> getRegions() {
        return ResponseEntity.ok(ApiResponse.success(
            EthiopiaRegions.REGIONS_WITH_CITIES,
            "Ethiopian regions retrieved"));
    }

    // GET /api/reference/regions/{region}/cities
    // PUBLIC
    // Returns cities for a specific region
    @Cacheable(value = "ethiopia-regions", key = "#region")
    @GetMapping("/regions/{region}/cities")
    public ResponseEntity<ApiResponse<List<String>>> getCitiesForRegion(
            @PathVariable String region) {
        List<String> cities = EthiopiaRegions.getCitiesForRegion(region);
        return ResponseEntity.ok(ApiResponse.success(
            cities, "Cities retrieved"));
    }
}
