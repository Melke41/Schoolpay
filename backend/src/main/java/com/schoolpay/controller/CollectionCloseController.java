package com.schoolpay.controller;

import com.schoolpay.dto.ApiResponse;
import com.schoolpay.dto.CollectionClose.*;
import com.schoolpay.service.CollectionCloseService;
import com.schoolpay.util.SecurityUtil;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/admin/reports/closes")
@RequiredArgsConstructor
@PreAuthorize("hasRole('SCHOOL_ADMIN')")
public class CollectionCloseController {
    private final SecurityUtil security;
    private final CollectionCloseService service;

    @GetMapping
    public ApiResponse<List<Entry>> queue() {
        return ApiResponse.success(service.queue(security.getCurrentSchoolId(), security.getCurrentAdminId()), "Open reviews");
    }

    @GetMapping("/{day}")
    public ApiResponse<View> view(@PathVariable LocalDate day, @RequestParam(required=false) Integer revision) {
        return ApiResponse.success(service.view(security.getCurrentSchoolId(), security.getCurrentAdminId(), day, revision), "Day close");
    }

    @PostMapping("/{day}/preview")
    public ApiResponse<Result> preview(@PathVariable LocalDate day, @RequestParam String snapshot,
                                       @Valid @RequestBody Evidence evidence) {
        return ApiResponse.success(service.preview(security.getCurrentSchoolId(), security.getCurrentAdminId(),
                day, snapshot, evidence), "Statement comparison");
    }

    @PostMapping("/{day}")
    public ApiResponse<View> submit(@PathVariable LocalDate day, @Valid @RequestBody Request request) {
        return ApiResponse.success(service.submit(security.getCurrentSchoolId(), security.getCurrentAdminId(), day, request), "Saved for review");
    }

    @PostMapping("/{day}/{id}/approve")
    public ApiResponse<View> approve(@PathVariable LocalDate day, @PathVariable long id) {
        return ApiResponse.success(service.approve(security.getCurrentSchoolId(), security.getCurrentAdminId(), day, id), "Approved");
    }
}
