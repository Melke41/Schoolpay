package com.schoolpay.controller;

import com.schoolpay.dto.ApiResponse;
import com.schoolpay.util.EthiopiaRegions;
import com.schoolpay.util.EthiopianCalendarUtil;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/reference")
public class ReferenceController {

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
