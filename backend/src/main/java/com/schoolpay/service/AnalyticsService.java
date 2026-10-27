package com.schoolpay.service;

import com.schoolpay.dto.*;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.model.Subscription;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.repository.SubscriptionRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.Month;
import java.time.format.TextStyle;
import java.util.*;
import java.util.stream.Collectors;

@Service
@Slf4j
@Transactional(readOnly = true)
public class AnalyticsService {

    @Autowired
    private PaymentRepository paymentRepository;

    @Autowired
    private StudentRepository studentRepository;

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired(required = false)
    private SubscriptionRepository subscriptionRepository;

    @Autowired(required = false)
    private com.schoolpay.repository.PlatformFeeLedgerRepository platformFeeLedgerRepository;

    public SchoolAnalyticsResponse getSchoolAnalytics(Long schoolId, Integer year) {
        LocalDate today = LocalDate.now();
        int targetYear = (year != null) ? year : today.getYear();
        int currentMonth = today.getMonthValue();

        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        SchoolAnalyticsResponse response = new SchoolAnalyticsResponse();
        response.setSchoolId(schoolId);
        response.setSchoolName(school.getName());
        response.setYear(targetYear);
        response.setCurrentMonthName(Month.of(currentMonth).getDisplayName(TextStyle.FULL, Locale.ENGLISH));

        // ── KPIs ─────────────────────────────────

        // 1. Active student count — ONE query
        Long activeStudents = studentRepository.countBySchoolIdAndIsActiveTrue(schoolId);
        if (activeStudents == null) activeStudents = 0L;
        response.setTotalActiveStudents(activeStudents);

        // 2. Students paid this month — ONE query
        Long studentsPaidThisMonth = paymentRepository.countDistinctStudentsPaid(schoolId, currentMonth, targetYear);
        if (studentsPaidThisMonth == null) studentsPaidThisMonth = 0L;
        response.setTotalStudentsPaidThisMonth(studentsPaidThisMonth);

        // 3. Collection rate
        double collectionRate = activeStudents > 0
                ? Math.min(100.0, (studentsPaidThisMonth * 100.0) / activeStudents)
                : 0.0;
        response.setCollectionRateThisMonth(Math.round(collectionRate * 10.0) / 10.0);

        // 4. Total collected this month — ONE query
        BigDecimal collectedThisMonth = paymentRepository.getTotalCollectedByMonth(schoolId, currentMonth, targetYear);
        response.setTotalCollectedThisMonth(collectedThisMonth != null ? collectedThisMonth : BigDecimal.ZERO);

        // ── Monthly Trend ─────────────────────────
        // ONE aggregation query instead of 12 queries
        List<Object[]> monthlyRaw = paymentRepository.getMonthlyTotals(schoolId, targetYear);

        Map<Integer, Object[]> monthlyMap = monthlyRaw.stream()
                .filter(row -> row != null && row.length > 0 && row[0] != null)
                .collect(Collectors.toMap(
                        row -> ((Number) row[0]).intValue(),
                        row -> row,
                        (existing, replacement) -> existing
                ));

        List<MonthlyCollectionData> monthlyTrend = new ArrayList<>();
        BigDecimal yearTotal = BigDecimal.ZERO;
        long yearPaymentCount = 0;

        for (int m = 1; m <= 12; m++) {
            MonthlyCollectionData data = new MonthlyCollectionData();
            data.setMonth(m);
            data.setMonthName(Month.of(m).getDisplayName(TextStyle.SHORT, Locale.ENGLISH));

            Object[] row = monthlyMap.get(m);
            if (row != null) {
                long count = row[1] != null ? ((Number) row[1]).longValue() : 0L;
                BigDecimal total = row[2] != null ? (BigDecimal) row[2] : BigDecimal.ZERO;
                long students = row[3] != null ? ((Number) row[3]).longValue() : 0L;

                data.setPaymentCount(count);
                data.setTotalCollected(total);
                data.setStudentsPaid(students);
                data.setCollectionRate(activeStudents > 0
                        ? Math.min(100.0, Math.round(((students * 100.0) / activeStudents) * 10.0) / 10.0)
                        : 0.0);

                yearTotal = yearTotal.add(total);
                yearPaymentCount += count;
            } else {
                data.setPaymentCount(0L);
                data.setTotalCollected(BigDecimal.ZERO);
                data.setStudentsPaid(0L);
                data.setCollectionRate(0.0);
            }
            monthlyTrend.add(data);
        }

        response.setMonthlyTrend(monthlyTrend);
        response.setTotalCollectedThisYear(yearTotal);
        response.setTotalPaymentsThisYear(yearPaymentCount);

        // ── Fee Type Breakdown ────────────────────
        // ONE aggregation query
        List<Object[]> feeRaw = paymentRepository.getFeeTypeBreakdown(schoolId, targetYear);
        final BigDecimal grandTotal = yearTotal;

        List<FeeTypeBreakdown> feeBreakdown = feeRaw.stream()
                .filter(row -> row != null && row.length >= 5)
                .map(row -> {
                    FeeTypeBreakdown fb = new FeeTypeBreakdown();
                    fb.setFeeTypeName((String) row[1]);
                    fb.setFeeTypeCategory((String) row[2]);
                    fb.setPaymentCount(row[3] != null ? ((Number) row[3]).longValue() : 0L);
                    BigDecimal total = row[4] != null ? (BigDecimal) row[4] : BigDecimal.ZERO;
                    fb.setTotalCollected(total);
                    fb.setPercentage(grandTotal.compareTo(BigDecimal.ZERO) > 0
                            ? total.divide(grandTotal, 4, RoundingMode.HALF_UP)
                                   .multiply(new BigDecimal("100"))
                                   .doubleValue()
                            : 0.0);
                    return fb;
                })
                .collect(Collectors.toList());

        response.setFeeTypeBreakdown(feeBreakdown);

        // ── Payment Method Breakdown ──────────────
        // ONE aggregation query
        List<Object[]> methodRaw = paymentRepository.getMethodBreakdown(schoolId, targetYear);

        List<PaymentMethodBreakdown> methodBreakdown = methodRaw.stream()
                .filter(row -> row != null && row.length >= 3)
                .map(row -> {
                    PaymentMethodBreakdown mb = new PaymentMethodBreakdown();
                    mb.setMethod((String) row[0]);
                    mb.setCount(row[1] != null ? ((Number) row[1]).longValue() : 0L);
                    BigDecimal total = row[2] != null ? (BigDecimal) row[2] : BigDecimal.ZERO;
                    mb.setTotalAmount(total);
                    mb.setPercentage(grandTotal.compareTo(BigDecimal.ZERO) > 0
                            ? total.divide(grandTotal, 4, RoundingMode.HALF_UP)
                                   .multiply(new BigDecimal("100"))
                                   .doubleValue()
                            : 0.0);
                    return mb;
                })
                .collect(Collectors.toList());

        response.setMethodBreakdown(methodBreakdown);

        // ── Outstanding Students ──────────────────
        // ONE query — top 5 only
        Pageable top5 = PageRequest.of(0, 5);
        List<Student> unpaidStudents = paymentRepository.findStudentsWithUnpaidFees(
                schoolId, currentMonth, targetYear, top5);

        List<OutstandingStudentSummary> outstanding = unpaidStudents.stream()
                .map(s -> {
                    OutstandingStudentSummary oss = new OutstandingStudentSummary();
                    oss.setStudentId(s.getId());
                    oss.setStudentName(s.getFullName());
                    oss.setGrade(s.getGrade());
                    oss.setTotalOutstanding(BigDecimal.ZERO);
                    oss.setUnpaidFeesCount(1);
                    return oss;
                })
                .collect(Collectors.toList());

        response.setTopUnpaidStudents(outstanding);

        // ── Peak Payment Days ─────────────────────
        // ONE aggregation query
        List<Object[]> peakRaw = paymentRepository.getPeakPaymentDays(schoolId, targetYear);

        List<PeakDayData> peakDays = peakRaw.stream()
                .filter(row -> row != null && row.length >= 3 && row[0] != null)
                .limit(15) // top 15 days
                .map(row -> {
                    PeakDayData pd = new PeakDayData();
                    pd.setDayOfMonth(((Number) row[0]).intValue());
                    pd.setPaymentCount(row[1] != null ? ((Number) row[1]).longValue() : 0L);
                    pd.setTotalAmount(row[2] != null ? (BigDecimal) row[2] : BigDecimal.ZERO);
                    return pd;
                })
                .sorted(Comparator.comparing(PeakDayData::getDayOfMonth))
                .collect(Collectors.toList());

        response.setPeakPaymentDays(peakDays);

        log.info("Analytics for school {} year {}: DB queries used ~8 (all aggregated, was 2000+)",
                schoolId, targetYear);

        return response;
    }

    public SystemAnalyticsResponse getSystemAnalytics(Integer year) {
        int targetYear = (year != null) ? year : LocalDate.now().getYear();

        SystemAnalyticsResponse response = new SystemAnalyticsResponse();
        response.setYear(targetYear);

        // School counts — ONE query each
        response.setTotalSchools(schoolRepository.count());
        Long activeCount = schoolRepository.countBySubscriptionStatus("ACTIVE");
        response.setActiveSchoolsCount(activeCount != null ? activeCount : 0L);
        Long trialCount = schoolRepository.countBySubscriptionStatus("TRIAL");
        response.setTrialSchoolsCount(trialCount != null ? trialCount : 0L);

        // Total students — ONE query
        Long studentCount = studentRepository.countByIsActiveTrue();
        response.setTotalStudents(studentCount != null ? studentCount : 0L);

        // System monthly trend — ONE query
        List<Object[]> systemRaw = paymentRepository.getSystemMonthlyTotals(targetYear);

        Map<Integer, Object[]> systemMap = systemRaw.stream()
                .filter(row -> row != null && row.length > 0 && row[0] != null)
                .collect(Collectors.toMap(
                        row -> ((Number) row[0]).intValue(),
                        row -> row,
                        (existing, replacement) -> existing
                ));

        List<MonthlyCollectionData> systemTrend = new ArrayList<>();
        BigDecimal systemYearTotal = BigDecimal.ZERO;
        long systemYearCount = 0;

        for (int m = 1; m <= 12; m++) {
            MonthlyCollectionData data = new MonthlyCollectionData();
            data.setMonth(m);
            data.setMonthName(Month.of(m).getDisplayName(TextStyle.SHORT, Locale.ENGLISH));

            Object[] row = systemMap.get(m);
            if (row != null) {
                long count = row[1] != null ? ((Number) row[1]).longValue() : 0L;
                BigDecimal total = row[2] != null ? (BigDecimal) row[2] : BigDecimal.ZERO;
                data.setPaymentCount(count);
                data.setTotalCollected(total);
                data.setStudentsPaid(0L);
                data.setCollectionRate(0.0);
                systemYearTotal = systemYearTotal.add(total);
                systemYearCount += count;
            } else {
                data.setPaymentCount(0L);
                data.setTotalCollected(BigDecimal.ZERO);
                data.setStudentsPaid(0L);
                data.setCollectionRate(0.0);
            }
            systemTrend.add(data);
        }

        response.setSystemMonthlyTrend(systemTrend);
        response.setTotalVolumeThisYear(systemYearTotal);
        response.setTotalPaymentsThisYear(systemYearCount);

        // Subscription revenue
        if (subscriptionRepository != null) {
            List<Subscription> subs = subscriptionRepository.findByBillingYear(targetYear);
            BigDecimal subRevenue = subs.stream()
                    .filter(s -> "PAID".equalsIgnoreCase(s.getStatus()) && s.getAmount() != null)
                    .map(Subscription::getAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            response.setTotalRevenueThisYear(subRevenue);
        } else {
            response.setTotalRevenueThisYear(BigDecimal.ZERO);
        }

        // Platform fee revenue
        if (platformFeeLedgerRepository != null) {
            BigDecimal feeRev = platformFeeLedgerRepository.getTotalFeeRevenueByStatus(com.schoolpay.model.PlatformFeeStatus.ACCRUED);
            response.setTotalPlatformFeeRevenue(feeRev != null ? feeRev.setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        } else {
            response.setTotalPlatformFeeRevenue(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        }

        // Top schools — empty list or pre-calculated
        response.setTopSchools(new ArrayList<>());

        return response;
    }
}
