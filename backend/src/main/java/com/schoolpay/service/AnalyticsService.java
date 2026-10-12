package com.schoolpay.service;

import com.schoolpay.dto.*;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.FeeType;
import com.schoolpay.model.Payment;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.model.Subscription;
import com.schoolpay.repository.FeeTypeRepository;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.repository.SubscriptionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.Month;
import java.time.format.TextStyle;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AnalyticsService {

    private final SchoolRepository schoolRepository;
    private final StudentRepository studentRepository;
    private final PaymentRepository paymentRepository;
    private final FeeTypeRepository feeTypeRepository;
    private final SubscriptionRepository subscriptionRepository;

    public SchoolAnalyticsResponse getSchoolAnalytics(Long schoolId, Integer year) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found with id: " + schoolId));

        int targetYear = (year != null) ? year : LocalDate.now().getYear();
        LocalDate today = LocalDate.now();
        int currentMonth = (targetYear == today.getYear()) ? today.getMonthValue() : today.getMonthValue();
        String currentMonthName = Month.of(currentMonth).getDisplayName(TextStyle.FULL, Locale.ENGLISH);

        List<Student> activeStudents = studentRepository.findBySchoolIdAndIsActiveTrue(schoolId);
        long totalActiveStudents = activeStudents.size();

        // 1. Paid payments for this school in target year
        List<Payment> yearPayments = paymentRepository.findBySchoolIdAndYear(schoolId, targetYear);
        List<Payment> paidYearPayments = yearPayments.stream()
                .filter(p -> "PAID".equalsIgnoreCase(p.getStatus()))
                .collect(Collectors.toList());

        // This month's paid payments
        List<Payment> paidThisMonth = paidYearPayments.stream()
                .filter(p -> p.getMonth() != null && p.getMonth() == currentMonth)
                .collect(Collectors.toList());

        long totalStudentsPaidThisMonth = paidThisMonth.stream()
                .map(p -> p.getStudent() != null ? p.getStudent().getId() : null)
                .filter(Objects::nonNull)
                .distinct()
                .count();

        double rawRate = totalActiveStudents > 0
                ? ((double) totalStudentsPaidThisMonth / totalActiveStudents) * 100.0
                : 0.0;
        double collectionRateThisMonth = Math.min(100.0, Math.round(rawRate * 10.0) / 10.0);

        BigDecimal totalCollectedThisMonth = paidThisMonth.stream()
                .map(Payment::getAmount)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalCollectedThisYear = paidYearPayments.stream()
                .map(Payment::getAmount)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        long totalPaymentsThisYear = paidYearPayments.size();

        // 2. Monthly collection trend (12 months)
        List<MonthlyCollectionData> monthlyTrend = new ArrayList<>();
        for (int m = 1; m <= 12; m++) {
            final int monthNum = m;
            List<Payment> monthPayments = paidYearPayments.stream()
                    .filter(p -> p.getMonth() != null && p.getMonth() == monthNum)
                    .collect(Collectors.toList());

            BigDecimal monthCollected = monthPayments.stream()
                    .map(Payment::getAmount)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            long count = monthPayments.size();

            long studentsPaid = monthPayments.stream()
                    .map(p -> p.getStudent() != null ? p.getStudent().getId() : null)
                    .filter(Objects::nonNull)
                    .distinct()
                    .count();

            double monthRawRate = totalActiveStudents > 0
                    ? ((double) studentsPaid / totalActiveStudents) * 100.0
                    : 0.0;
            double monthCollectionRate = Math.min(100.0, Math.round(monthRawRate * 10.0) / 10.0);

            monthlyTrend.add(MonthlyCollectionData.builder()
                    .month(monthNum)
                    .monthName(Month.of(monthNum).getDisplayName(TextStyle.FULL, Locale.ENGLISH))
                    .totalCollected(monthCollected)
                    .paymentCount(count)
                    .studentsPaid(studentsPaid)
                    .collectionRate(monthCollectionRate)
                    .build());
        }

        // 3. Fee type breakdown for the year
        List<FeeTypeBreakdown> feeTypeBreakdown = new ArrayList<>();
        Map<Long, List<Payment>> paymentsByFeeType = paidYearPayments.stream()
                .filter(p -> p.getFeeType() != null)
                .collect(Collectors.groupingBy(p -> p.getFeeType().getId()));

        List<FeeType> schoolFeeTypes = feeTypeRepository.findBySchoolId(schoolId);
        Map<Long, FeeType> feeTypeMap = schoolFeeTypes.stream()
                .collect(Collectors.toMap(FeeType::getId, ft -> ft, (a, b) -> a));

        for (Map.Entry<Long, List<Payment>> entry : paymentsByFeeType.entrySet()) {
            FeeType ft = feeTypeMap.get(entry.getKey());
            if (ft == null && !entry.getValue().isEmpty()) {
                ft = entry.getValue().get(0).getFeeType();
            }
            String name = ft != null ? ft.getName() : "Fee Type #" + entry.getKey();
            String category = ft != null && ft.getType() != null ? ft.getType() : "TUITION";
            BigDecimal collected = entry.getValue().stream()
                    .map(Payment::getAmount)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            long count = entry.getValue().size();

            double pct = totalCollectedThisYear.compareTo(BigDecimal.ZERO) > 0
                    ? (collected.doubleValue() / totalCollectedThisYear.doubleValue()) * 100.0
                    : 0.0;
            pct = Math.round(pct * 10.0) / 10.0;

            feeTypeBreakdown.add(FeeTypeBreakdown.builder()
                    .feeTypeName(name)
                    .feeTypeCategory(category)
                    .totalCollected(collected)
                    .paymentCount(count)
                    .percentage(pct)
                    .build());
        }

        feeTypeBreakdown.sort(Comparator.comparing(FeeTypeBreakdown::getTotalCollected).reversed());

        // Normalize percentages so they sum to 100% when there is collected revenue
        if (!feeTypeBreakdown.isEmpty() && totalCollectedThisYear.compareTo(BigDecimal.ZERO) > 0) {
            double currentSum = feeTypeBreakdown.stream().mapToDouble(FeeTypeBreakdown::getPercentage).sum();
            if (Math.abs(currentSum - 100.0) > 0.05) {
                double diff = 100.0 - currentSum;
                FeeTypeBreakdown first = feeTypeBreakdown.get(0);
                first.setPercentage(Math.round((first.getPercentage() + diff) * 10.0) / 10.0);
            }
        }

        // 4. Payment method breakdown for the year
        // Rule: methodBreakdown only includes methods that have at least 1 payment — never show TELEBIRR with 0 payments
        List<PaymentMethodBreakdown> methodBreakdown = new ArrayList<>();
        Map<String, List<Payment>> paymentsByMethod = paidYearPayments.stream()
                .filter(p -> p.getPaymentMethod() != null)
                .collect(Collectors.groupingBy(p -> p.getPaymentMethod().toUpperCase()));

        for (Map.Entry<String, List<Payment>> entry : paymentsByMethod.entrySet()) {
            if (entry.getValue().isEmpty()) continue;
            String method = entry.getKey();
            long count = entry.getValue().size();
            BigDecimal amount = entry.getValue().stream()
                    .map(Payment::getAmount)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            double pct = totalCollectedThisYear.compareTo(BigDecimal.ZERO) > 0
                    ? (amount.doubleValue() / totalCollectedThisYear.doubleValue()) * 100.0
                    : 0.0;
            pct = Math.round(pct * 10.0) / 10.0;

            methodBreakdown.add(PaymentMethodBreakdown.builder()
                    .method(method)
                    .count(count)
                    .totalAmount(amount)
                    .percentage(pct)
                    .build());
        }
        methodBreakdown.sort(Comparator.comparing(PaymentMethodBreakdown::getTotalAmount).reversed());

        if (!methodBreakdown.isEmpty() && totalCollectedThisYear.compareTo(BigDecimal.ZERO) > 0) {
            double currentSum = methodBreakdown.stream().mapToDouble(PaymentMethodBreakdown::getPercentage).sum();
            if (Math.abs(currentSum - 100.0) > 0.05) {
                double diff = 100.0 - currentSum;
                PaymentMethodBreakdown first = methodBreakdown.get(0);
                first.setPercentage(Math.round((first.getPercentage() + diff) * 10.0) / 10.0);
            }
        }

        // 5. Outstanding analysis: Top 5 unpaid students this month
        List<FeeType> activeFeeTypes = feeTypeRepository.findBySchoolIdAndIsActiveTrue(schoolId);
        List<OutstandingStudentSummary> unpaidStudents = new ArrayList<>();

        for (Student student : activeStudents) {
            boolean hasBus = Boolean.TRUE.equals(student.getHasBus());
            List<FeeType> relevantFees = activeFeeTypes.stream()
                    .filter(ft -> hasBus || !"BUS".equalsIgnoreCase(ft.getType()))
                    .collect(Collectors.toList());

            int unpaidCount = 0;
            BigDecimal studentOutstanding = BigDecimal.ZERO;

            for (FeeType ft : relevantFees) {
                boolean paid = paidThisMonth.stream().anyMatch(p ->
                        p.getStudent() != null && student.getId().equals(p.getStudent().getId())
                        && p.getFeeType() != null && ft.getId().equals(p.getFeeType().getId())
                );

                if (!paid) {
                    unpaidCount++;
                    if (ft.getAmount() != null) {
                        studentOutstanding = studentOutstanding.add(ft.getAmount());
                    }
                }
            }

            if (unpaidCount > 0) {
                unpaidStudents.add(OutstandingStudentSummary.builder()
                        .studentId(student.getId())
                        .studentName(student.getFullName())
                        .grade(student.getGrade())
                        .totalOutstanding(studentOutstanding)
                        .unpaidFeesCount(unpaidCount)
                        .build());
            }
        }

        List<OutstandingStudentSummary> topUnpaidStudents = unpaidStudents.stream()
                .sorted(Comparator.comparing(OutstandingStudentSummary::getTotalOutstanding).reversed())
                .limit(5)
                .collect(Collectors.toList());

        // 6. Peak payment days
        // Rule: Peak days only include days that have payments — don't show all 31 days if most are empty
        Map<Integer, List<Payment>> paymentsByDay = new HashMap<>();
        for (Payment p : paidYearPayments) {
            int day = p.getPaidAt() != null
                    ? p.getPaidAt().getDayOfMonth()
                    : (p.getCreatedAt() != null ? p.getCreatedAt().getDayOfMonth() : 1);
            paymentsByDay.computeIfAbsent(day, k -> new ArrayList<>()).add(p);
        }

        List<PeakDayData> peakPaymentDays = new ArrayList<>();
        for (Map.Entry<Integer, List<Payment>> entry : paymentsByDay.entrySet()) {
            int day = entry.getKey();
            long count = entry.getValue().size();
            BigDecimal dayTotal = entry.getValue().stream()
                    .map(Payment::getAmount)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            peakPaymentDays.add(PeakDayData.builder()
                    .dayOfMonth(day)
                    .paymentCount(count)
                    .totalAmount(dayTotal)
                    .build());
        }
        peakPaymentDays.sort(Comparator.comparing(PeakDayData::getDayOfMonth));

        return SchoolAnalyticsResponse.builder()
                .schoolId(school.getId())
                .schoolName(school.getName())
                .year(targetYear)
                .currentMonthName(currentMonthName)
                .totalActiveStudents(totalActiveStudents)
                .totalStudentsPaidThisMonth(totalStudentsPaidThisMonth)
                .collectionRateThisMonth(collectionRateThisMonth)
                .totalCollectedThisMonth(totalCollectedThisMonth)
                .totalCollectedThisYear(totalCollectedThisYear)
                .totalPaymentsThisYear(totalPaymentsThisYear)
                .monthlyTrend(monthlyTrend)
                .feeTypeBreakdown(feeTypeBreakdown)
                .methodBreakdown(methodBreakdown)
                .topUnpaidStudents(topUnpaidStudents)
                .peakPaymentDays(peakPaymentDays)
                .build();
    }

    public SystemAnalyticsResponse getSystemAnalytics(Integer year) {
        int targetYear = (year != null) ? year : LocalDate.now().getYear();

        List<School> schools = schoolRepository.findAll();
        long totalSchools = schools.size();

        List<Student> allStudents = studentRepository.findAll();
        long totalStudents = allStudents.stream().filter(s -> Boolean.TRUE.equals(s.getIsActive())).count();

        // System payments for year
        List<Payment> yearPayments = paymentRepository.findByYear(targetYear);
        List<Payment> paidYearPayments = yearPayments.stream()
                .filter(p -> "PAID".equalsIgnoreCase(p.getStatus()))
                .collect(Collectors.toList());

        long totalPaymentsThisYear = paidYearPayments.size();
        BigDecimal totalVolumeThisYear = paidYearPayments.stream()
                .map(Payment::getAmount)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        // Subscription revenue for this year
        List<Subscription> yearSubs = subscriptionRepository.findByBillingYear(targetYear);
        BigDecimal totalRevenueThisYear = yearSubs.stream()
                .filter(s -> "PAID".equalsIgnoreCase(s.getStatus()))
                .map(Subscription::getAmount)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        // System monthly trend (12 months)
        List<MonthlyCollectionData> systemMonthlyTrend = new ArrayList<>();
        for (int m = 1; m <= 12; m++) {
            final int monthNum = m;
            List<Payment> monthPayments = paidYearPayments.stream()
                    .filter(p -> p.getMonth() != null && p.getMonth() == monthNum)
                    .collect(Collectors.toList());

            BigDecimal monthCollected = monthPayments.stream()
                    .map(Payment::getAmount)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            long count = monthPayments.size();

            long studentsPaid = monthPayments.stream()
                    .map(p -> p.getStudent() != null ? p.getStudent().getId() : null)
                    .filter(Objects::nonNull)
                    .distinct()
                    .count();

            double rawRate = totalStudents > 0
                    ? ((double) studentsPaid / totalStudents) * 100.0
                    : 0.0;
            double monthCollectionRate = Math.min(100.0, Math.round(rawRate * 10.0) / 10.0);

            systemMonthlyTrend.add(MonthlyCollectionData.builder()
                    .month(monthNum)
                    .monthName(Month.of(monthNum).getDisplayName(TextStyle.FULL, Locale.ENGLISH))
                    .totalCollected(monthCollected)
                    .paymentCount(count)
                    .studentsPaid(studentsPaid)
                    .collectionRate(monthCollectionRate)
                    .build());
        }

        // Top performing schools
        List<SchoolPerformanceData> topSchools = new ArrayList<>();
        Map<Long, List<Payment>> paymentsBySchool = paidYearPayments.stream()
                .filter(p -> p.getSchool() != null)
                .collect(Collectors.groupingBy(p -> p.getSchool().getId()));

        Map<Long, List<Student>> studentsBySchool = allStudents.stream()
                .filter(s -> Boolean.TRUE.equals(s.getIsActive()) && s.getSchool() != null)
                .collect(Collectors.groupingBy(s -> s.getSchool().getId()));

        for (School s : schools) {
            Long sId = s.getId();
            List<Student> schoolStudents = studentsBySchool.getOrDefault(sId, Collections.emptyList());
            long schoolStudentCount = schoolStudents.size();

            List<Payment> schoolPayments = paymentsBySchool.getOrDefault(sId, Collections.emptyList());
            BigDecimal schoolCollected = schoolPayments.stream()
                    .map(Payment::getAmount)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            long schoolStudentsPaid = schoolPayments.stream()
                    .map(p -> p.getStudent() != null ? p.getStudent().getId() : null)
                    .filter(Objects::nonNull)
                    .distinct()
                    .count();

            double rawRate = schoolStudentCount > 0
                    ? ((double) schoolStudentsPaid / schoolStudentCount) * 100.0
                    : 0.0;
            double colRate = Math.min(100.0, Math.round(rawRate * 10.0) / 10.0);

            topSchools.add(SchoolPerformanceData.builder()
                    .schoolId(sId)
                    .schoolName(s.getName())
                    .totalStudents(schoolStudentCount)
                    .totalCollectedThisYear(schoolCollected)
                    .collectionRate(colRate)
                    .subscriptionStatus(s.getSubscriptionStatus() != null ? s.getSubscriptionStatus() : "INACTIVE")
                    .build());
        }

        topSchools.sort(Comparator.comparing(SchoolPerformanceData::getTotalCollectedThisYear).reversed());

        long activeSchoolsCount = schools.stream()
                .filter(s -> "ACTIVE".equalsIgnoreCase(s.getSubscriptionStatus()))
                .count();

        long trialSchoolsCount = schools.stream()
                .filter(s -> "TRIAL".equalsIgnoreCase(s.getSubscriptionStatus()))
                .count();

        return SystemAnalyticsResponse.builder()
                .year(targetYear)
                .totalSchools(totalSchools)
                .totalStudents(totalStudents)
                .totalPaymentsThisYear(totalPaymentsThisYear)
                .totalVolumeThisYear(totalVolumeThisYear)
                .totalRevenueThisYear(totalRevenueThisYear)
                .systemMonthlyTrend(systemMonthlyTrend)
                .topSchools(topSchools)
                .activeSchoolsCount(activeSchoolsCount)
                .trialSchoolsCount(trialSchoolsCount)
                .build();
    }
}
