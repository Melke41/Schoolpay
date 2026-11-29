package com.schoolpay.service;

import com.schoolpay.dto.DashboardStatsResponse;
import com.schoolpay.dto.MonthTrendDto;
import com.schoolpay.dto.RecentPaymentDto;
import com.schoolpay.model.Payment;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.StudentRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.cache.caffeine.CaffeineCache;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@Transactional(readOnly = true)
public class DashboardService {

    private final StudentRepository studentRepository;
    private final PaymentRepository paymentRepository;
    private final CacheManager cacheManager;

    @Autowired
    public DashboardService(StudentRepository studentRepository,
                            PaymentRepository paymentRepository,
                            @Autowired(required = false) CacheManager cacheManager) {
        this.studentRepository = studentRepository;
        this.paymentRepository = paymentRepository;
        this.cacheManager = cacheManager;
    }

    public DashboardService(StudentRepository studentRepository, PaymentRepository paymentRepository) {
        this(studentRepository, paymentRepository, null);
    }

    @Cacheable(value = "dashboard-stats", key = "#schoolId")
    public DashboardStatsResponse getDashboardStats(Long schoolId) {
        LocalDate now = LocalDate.now();
        return computeDashboardStats(schoolId, now.getMonthValue(), now.getYear());
    }

    @Cacheable(value = "dashboard-stats", key = "#schoolId + '::' + #month + '::' + #year")
    public DashboardStatsResponse getDashboardStats(Long schoolId, Integer month, Integer year) {
        LocalDate now = LocalDate.now();
        int targetMonth = month != null ? month : now.getMonthValue();
        int targetYear = year != null ? year : now.getYear();
        return computeDashboardStats(schoolId, targetMonth, targetYear);
    }

    private DashboardStatsResponse computeDashboardStats(Long schoolId, int targetMonth, int targetYear) {
        long totalStudents = Optional.ofNullable(studentRepository.countBySchoolId(schoolId)).orElse(0L);
        long activeStudents = Optional.ofNullable(studentRepository.countBySchoolIdAndIsActiveTrue(schoolId)).orElse(0L);

        BigDecimal collectedThisMonth = Optional.ofNullable(
                paymentRepository.getTotalCollectedByMonth(schoolId, targetMonth, targetYear))
                .orElse(BigDecimal.ZERO);

        long distinctStudentsPaidThisMonth = Optional.ofNullable(
                paymentRepository.countDistinctStudentsPaid(schoolId, targetMonth, targetYear))
                .orElse(0L);

        long unpaidThisMonth = Math.max(0, activeStudents - distinctStudentsPaidThisMonth);

        BigDecimal tuitionCollected = BigDecimal.ZERO;
        BigDecimal busCollected = BigDecimal.ZERO;
        List<Object[]> categoryTotals = paymentRepository.getTotalCollectedByFeeCategory(schoolId, targetMonth, targetYear);
        if (categoryTotals != null) {
            for (Object[] row : categoryTotals) {
                String type = row[0] != null ? row[0].toString() : "";
                BigDecimal amount = row[1] != null ? (BigDecimal) row[1] : BigDecimal.ZERO;
                if ("TUITION".equalsIgnoreCase(type)) {
                    tuitionCollected = tuitionCollected.add(amount);
                } else if ("BUS".equalsIgnoreCase(type)) {
                    busCollected = busCollected.add(amount);
                }
            }
        }

        // Load monthly aggregates for the relevant year(s) (max 24 rows instead of full payment history)
        Map<YearMonth, BigDecimal> totalsByYm = new HashMap<>();
        YearMonth targetYm = YearMonth.of(targetYear, targetMonth);
        Set<Integer> yearsNeeded = new HashSet<>();
        for (int i = 5; i >= 0; i--) {
            yearsNeeded.add(targetYm.minusMonths(i).getYear());
        }
        for (Integer y : yearsNeeded) {
            List<Object[]> yearRows = paymentRepository.getMonthlyTotals(schoolId, y);
            if (yearRows != null) {
                for (Object[] row : yearRows) {
                    if (row[0] != null) {
                        int m = ((Number) row[0]).intValue();
                        BigDecimal sum = row[2] != null ? (BigDecimal) row[2] : BigDecimal.ZERO;
                        totalsByYm.put(YearMonth.of(y, m), sum);
                    }
                }
            }
        }

        // Exactly 6 items for last 6 months trend
        List<MonthTrendDto> last6MonthsTrend = new ArrayList<>();
        for (int i = 5; i >= 0; i--) {
            YearMonth ym = targetYm.minusMonths(i);
            String monthName = ym.getMonth().getDisplayName(TextStyle.SHORT, Locale.ENGLISH);
            BigDecimal total = totalsByYm.getOrDefault(ym, BigDecimal.ZERO);
            last6MonthsTrend.add(MonthTrendDto.builder()
                    .monthName(monthName)
                    .month(ym.getMonthValue())
                    .year(ym.getYear())
                    .totalCollected(total)
                    .build());
        }

        // Recent 5 payments via JOIN FETCH + LIMIT 5
        List<Payment> recentEntities = Optional.ofNullable(
                paymentRepository.findRecentPaidBySchoolIdWithDetails(schoolId, PageRequest.of(0, 5)))
                .orElse(Collections.emptyList());

        List<RecentPaymentDto> recentPayments = recentEntities.stream()
                .map(p -> RecentPaymentDto.builder()
                        .id(p.getId())
                        .studentName(p.getStudent() != null ? p.getStudent().getFullName() : "Unknown")
                        .feeTypeName(p.getFeeType() != null ? p.getFeeType().getName() : "Unknown")
                        .amount(p.getAmount())
                        .paymentMethod(p.getPaymentMethod())
                        .paidAt(p.getPaidAt())
                        .build())
                .collect(Collectors.toList());

        return DashboardStatsResponse.builder()
                .totalStudents(totalStudents)
                .activeStudents(activeStudents)
                .collectedThisMonth(collectedThisMonth)
                .unpaidThisMonth(unpaidThisMonth)
                .tuitionCollected(tuitionCollected)
                .busCollected(busCollected)
                .last6MonthsTrend(last6MonthsTrend)
                .recentPayments(recentPayments)
                .build();
    }

    @CacheEvict(value = "dashboard-stats", allEntries = true)
    public void evictDashboardCache() {
        log.debug("All dashboard cache evicted");
    }

    /**
     * Evicts only the target school's entries from dashboard-stats without invalidating other schools.
     */
    @CacheEvict(value = "dashboard-stats", key = "#schoolId")
    public void evictDashboardCache(Long schoolId) {
        if (schoolId != null && cacheManager != null) {
            Cache cache = cacheManager.getCache("dashboard-stats");
            if (cache instanceof CaffeineCache caffeineCache) {
                String prefix = schoolId + "::";
                caffeineCache.getNativeCache().asMap().keySet()
                        .removeIf(k -> Objects.equals(k, schoolId) || (k instanceof String s && s.startsWith(prefix)));
            }
        }
        log.debug("Dashboard cache evicted for school {}", schoolId);
    }
}
