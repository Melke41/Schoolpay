package com.schoolpay;

import com.schoolpay.dto.DashboardStatsResponse;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.service.DashboardService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;

import java.math.BigDecimal;
import java.util.Collections;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class CacheTenantIsolationTest extends AbstractPostgresIT {

    @Autowired
    private DashboardService dashboardService;

    @Autowired
    private CacheManager cacheManager;

    @MockBean
    private StudentRepository studentRepository;

    @MockBean
    private PaymentRepository paymentRepository;

    @Test
    @DisplayName("Dashboard cache keys are tenant-scoped and per-school eviction does not wipe other schools")
    void dashboardCacheIsTenantScopedAndEvictionIsIsolated() {
        Cache cache = cacheManager.getCache("dashboard-stats");
        assertNotNull(cache, "dashboard-stats cache must exist");
        cache.clear();

        when(studentRepository.countBySchoolId(1L)).thenReturn(100L);
        when(studentRepository.countBySchoolIdAndIsActiveTrue(1L)).thenReturn(95L);
        when(paymentRepository.getTotalCollectedByMonth(eq(1L), any(), any())).thenReturn(new BigDecimal("15000.00"));
        when(paymentRepository.countDistinctStudentsPaid(eq(1L), any(), any())).thenReturn(10L);
        when(paymentRepository.getTotalCollectedByFeeCategory(eq(1L), any(), any())).thenReturn(Collections.emptyList());
        when(paymentRepository.getMonthlyTotals(eq(1L), any())).thenReturn(Collections.emptyList());
        when(paymentRepository.findRecentPaidBySchoolIdWithDetails(eq(1L), any())).thenReturn(Collections.emptyList());

        when(studentRepository.countBySchoolId(2L)).thenReturn(250L);
        when(studentRepository.countBySchoolIdAndIsActiveTrue(2L)).thenReturn(240L);
        when(paymentRepository.getTotalCollectedByMonth(eq(2L), any(), any())).thenReturn(new BigDecimal("42000.00"));
        when(paymentRepository.countDistinctStudentsPaid(eq(2L), any(), any())).thenReturn(25L);
        when(paymentRepository.getTotalCollectedByFeeCategory(eq(2L), any(), any())).thenReturn(Collections.emptyList());
        when(paymentRepository.getMonthlyTotals(eq(2L), any())).thenReturn(Collections.emptyList());
        when(paymentRepository.findRecentPaidBySchoolIdWithDetails(eq(2L), any())).thenReturn(Collections.emptyList());

        DashboardStatsResponse s1 = dashboardService.getDashboardStats(1L);
        DashboardStatsResponse s1Monthly = dashboardService.getDashboardStats(1L, 11, 2026);
        DashboardStatsResponse s2 = dashboardService.getDashboardStats(2L);
        DashboardStatsResponse s2Monthly = dashboardService.getDashboardStats(2L, 11, 2026);

        assertEquals(100L, s1.getTotalStudents());
        assertEquals(100L, s1Monthly.getTotalStudents());
        assertEquals(250L, s2.getTotalStudents());
        assertEquals(250L, s2Monthly.getTotalStudents());

        // Second calls must hit cache (countBySchoolId called only twice per school: default + monthly)
        dashboardService.getDashboardStats(1L);
        dashboardService.getDashboardStats(2L);
        verify(studentRepository, times(2)).countBySchoolId(1L);
        verify(studentRepository, times(2)).countBySchoolId(2L);

        // Evict only School 1
        dashboardService.evictDashboardCache(1L);

        assertNull(cache.get(1L), "School 1 default cache entry should be evicted");
        assertNull(cache.get("1::11::2026"), "School 1 monthly cache entry should be evicted");
        assertNotNull(cache.get(2L), "School 2 default cache entry MUST remain cached");
        assertNotNull(cache.get("2::11::2026"), "School 2 monthly cache entry MUST remain cached");
    }
}
