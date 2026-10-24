package com.schoolpay.service;

import com.schoolpay.dto.DashboardStatsResponse;
import com.schoolpay.dto.MonthTrendDto;
import com.schoolpay.dto.RecentPaymentDto;
import com.schoolpay.model.Payment;
import com.schoolpay.model.Student;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.StudentRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
@org.springframework.transaction.annotation.Transactional(readOnly = true)
public class DashboardService {

    private final StudentRepository studentRepository;
    private final PaymentRepository paymentRepository;

    @Cacheable(value = "dashboard-stats", key = "#schoolId")
    public DashboardStatsResponse getDashboardStats(Long schoolId) {
        List<Student> allStudents = studentRepository.findBySchoolId(schoolId);
        long totalStudents = allStudents.size();
        long activeStudents = allStudents.stream().filter(Student::getIsActive).count();

        LocalDate now = LocalDate.now();
        int currentMonth = now.getMonthValue();
        int currentYear = now.getYear();

        List<Payment> allPaidPayments = paymentRepository.findBySchoolId(schoolId).stream()
                .filter(p -> "PAID".equalsIgnoreCase(p.getStatus()))
                .collect(Collectors.toList());

        List<Payment> thisMonthPayments = allPaidPayments.stream()
                .filter(p -> p.getMonth() != null && p.getMonth() == currentMonth && p.getYear() != null && p.getYear() == currentYear)
                .collect(Collectors.toList());

        BigDecimal collectedThisMonth = thisMonthPayments.stream()
                .map(Payment::getAmount)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        long distinctStudentsPaidThisMonth = thisMonthPayments.stream()
                .map(p -> p.getStudent() != null ? p.getStudent().getId() : null)
                .filter(Objects::nonNull)
                .distinct()
                .count();

        long unpaidThisMonth = Math.max(0, activeStudents - distinctStudentsPaidThisMonth);

        BigDecimal tuitionCollected = thisMonthPayments.stream()
                .filter(p -> p.getFeeType() != null && "TUITION".equalsIgnoreCase(p.getFeeType().getType()))
                .map(Payment::getAmount)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal busCollected = thisMonthPayments.stream()
                .filter(p -> p.getFeeType() != null && "BUS".equalsIgnoreCase(p.getFeeType().getType()))
                .map(Payment::getAmount)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        // Exactly 6 items for last 6 months trend
        List<MonthTrendDto> last6MonthsTrend = new ArrayList<>();
        YearMonth currentYm = YearMonth.of(currentYear, currentMonth);
        for (int i = 5; i >= 0; i--) {
            YearMonth ym = currentYm.minusMonths(i);
            int m = ym.getMonthValue();
            int y = ym.getYear();
            String monthName = ym.getMonth().getDisplayName(TextStyle.SHORT, Locale.ENGLISH);

            BigDecimal total = allPaidPayments.stream()
                    .filter(p -> p.getMonth() != null && p.getMonth() == m && p.getYear() != null && p.getYear() == y)
                    .map(Payment::getAmount)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            last6MonthsTrend.add(MonthTrendDto.builder()
                    .monthName(monthName)
                    .month(m)
                    .year(y)
                    .totalCollected(total)
                    .build());
        }

        // Recent 5 payments
        List<RecentPaymentDto> recentPayments = allPaidPayments.stream()
                .sorted((p1, p2) -> {
                    if (p1.getPaidAt() == null && p2.getPaidAt() == null) return 0;
                    if (p1.getPaidAt() == null) return 1;
                    if (p2.getPaidAt() == null) return -1;
                    return p2.getPaidAt().compareTo(p1.getPaidAt());
                })
                .limit(5)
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

    @Cacheable(value = "dashboard-stats", key = "#schoolId + '::' + #month + '::' + #year")
    public DashboardStatsResponse getDashboardStats(Long schoolId, Integer month, Integer year) {
        return getDashboardStats(schoolId);
    }

    @CacheEvict(value = "dashboard-stats", allEntries = true)
    public void evictDashboardCache() {
        log.debug("All dashboard cache evicted");
    }

    @CacheEvict(value = "dashboard-stats", allEntries = true)
    public void evictDashboardCache(Long schoolId) {
        log.debug("Dashboard cache evicted for school {}", schoolId);
    }
}
