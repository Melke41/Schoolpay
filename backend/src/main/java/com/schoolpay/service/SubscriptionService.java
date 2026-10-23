package com.schoolpay.service;

import com.schoolpay.dto.MonthlyRevenueItem;
import com.schoolpay.dto.SchoolResponse;
import com.schoolpay.dto.SubscriptionResponse;
import com.schoolpay.dto.SubscriptionSummary;
import com.schoolpay.dto.TrialStatusResponse;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.Admin;
import com.schoolpay.model.School;
import com.schoolpay.model.Subscription;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.SubscriptionRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Month;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import com.schoolpay.util.AuditDiff;
import java.util.Locale;
import java.util.Objects;
import java.util.stream.Collectors;

@Service
@Slf4j
@com.schoolpay.annotation.CrossTenantAccess(reason = "Platform-wide subscription billing operations")
public class SubscriptionService {

    @Autowired
    private SubscriptionRepository subscriptionRepository;

    @Autowired
    private SchoolRepository schoolRepository;

    @Autowired(required = false)
    private SchoolService schoolService;

    @Autowired(required = false)
    private AuditLogService auditLogService;

    @Autowired(required = false)
    private AdminRepository adminRepository;

    @Autowired(required = false)
    private NotificationService notificationService;

    @Autowired(required = false)
    private NotificationCenterService notificationCenterService;

    @Transactional
    public SubscriptionResponse createMonthlySubscription(
            Long schoolId,
            Integer month,
            Integer year,
            BigDecimal amount) {

        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        if (subscriptionRepository.findBySchoolIdAndBillingMonthAndBillingYear(schoolId, month, year).isPresent()) {
            throw new RuntimeException("Subscription already exists for this period");
        }

        LocalDate dueDate = YearMonth.of(year, month).atEndOfMonth();

        Subscription subscription = Subscription.builder()
                .school(school)
                .amount(amount != null ? amount : new BigDecimal("1500.00"))
                .status("UNPAID")
                .billingMonth(month)
                .billingYear(year)
                .dueDate(dueDate)
                .build();

        subscription = subscriptionRepository.save(subscription);
        return toResponse(subscription);
    }

    @Transactional
    public SubscriptionResponse markSubscriptionPaid(Long subscriptionId, String notes) {
        Subscription subscription = subscriptionRepository.findById(subscriptionId)
                .orElseThrow(() -> new ResourceNotFoundException("Subscription not found"));

        subscription.setStatus("PAID");
        subscription.setPaidAt(LocalDateTime.now());
        if (notes != null && !notes.trim().isEmpty()) {
            subscription.setNotes(notes);
        }

        School school = subscription.getSchool();
        school.setSubscriptionStatus("ACTIVE");

        // End date = last day of next month
        YearMonth nextMonth = YearMonth.of(subscription.getBillingYear(), subscription.getBillingMonth()).plusMonths(1);
        LocalDate candidateEndDate = nextMonth.atEndOfMonth();
        LocalDate nowNextMonthEnd = YearMonth.now().plusMonths(1).atEndOfMonth();
        LocalDate endDate = candidateEndDate.isAfter(nowNextMonthEnd) ? candidateEndDate : nowNextMonthEnd;
        school.setSubscriptionEndDate(endDate);

        schoolRepository.save(school);
        subscriptionRepository.save(subscription);

        if (schoolService != null) {
            schoolService.evictSchoolCache(school.getId());
        }

        if (auditLogService != null) {
            auditLogService.logAdminAction(
                "0900000000", "SUPER_ADMIN", null, school.getId(),
                "SUBSCRIPTION_PAID", "SUBSCRIPTION", 
                subscriptionId,
                AuditDiff.before("status", "UNPAID"),
                AuditDiff.after("status", "PAID",
                    "paidAt", LocalDateTime.now().toString()),
                "system");
        }

        if (notificationCenterService != null) {
            try {
                notificationCenterService.createNotification(
                        school.getId(),
                        "FEE_CONFIGURED",
                        "Subscription Activated",
                        String.format("Subscription for %s has been marked as PAID (ETB %.2f)",
                                getBillingPeriod(subscription.getBillingMonth(), subscription.getBillingYear()),
                                subscription.getAmount()),
                        subscription.getId(),
                        "SUBSCRIPTION"
                );
            } catch (Exception e) {
                log.warn("Failed to create in-app notification for subscription payment: {}", e.getMessage());
            }
        }

        return toResponse(subscription);
    }

    @Transactional
    public SubscriptionResponse markSubscriptionOverdue(Long subscriptionId) {
        Subscription subscription = subscriptionRepository.findById(subscriptionId)
                .orElseThrow(() -> new ResourceNotFoundException("Subscription not found"));

        subscription.setStatus("OVERDUE");

        School school = subscription.getSchool();
        school.setSubscriptionStatus("INACTIVE");

        schoolRepository.save(school);
        subscriptionRepository.save(subscription);

        if (schoolService != null) {
            schoolService.evictSchoolCache(school.getId());
        }

        // Send SMS warning to school admin
        try {
            String phone = null;
            if (adminRepository != null) {
                List<Admin> admins = adminRepository.findBySchoolId(school.getId());
                if (!admins.isEmpty()) {
                    phone = admins.get(0).getPhone();
                }
            }
            if (phone == null && school.getPhone() != null) {
                phone = school.getPhone();
            }

            if (phone != null && notificationService != null) {
                String message = String.format(
                        "SchoolPay Alert: Subscription for %s is overdue. Please renew immediately to avoid service interruption.",
                        school.getName()
                );
                notificationService.sendSms(phone, message, "subscription_overdue");
            }
        } catch (Exception e) {
            log.warn("Failed to send overdue SMS for school {}: {}", school.getId(), e.getMessage());
        }

        // Send in-app notification
        if (notificationCenterService != null) {
            try {
                notificationCenterService.createNotification(
                        school.getId(),
                        "SUBSCRIPTION_EXPIRING",
                        "Subscription Overdue",
                        "Your SchoolPay subscription is overdue. Please contact support to renew.",
                        subscription.getId(),
                        "SUBSCRIPTION"
                );
            } catch (Exception e) {
                log.warn("Failed to create in-app notification for overdue subscription: {}", e.getMessage());
            }
        }

        return toResponse(subscription);
    }

    public List<SubscriptionResponse> getSchoolSubscriptions(Long schoolId) {
        return subscriptionRepository.findBySchoolIdOrderByBillingYearDescBillingMonthDesc(schoolId)
                .stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    public List<SubscriptionResponse> getAllSubscriptions(String status, Integer month, Integer year) {
        List<Subscription> all = subscriptionRepository.findAllByOrderByBillingYearDescBillingMonthDescCreatedAtDesc();

        return all.stream()
                .filter(s -> status == null || status.isBlank() || status.equalsIgnoreCase(s.getStatus()))
                .filter(s -> month == null || Objects.equals(s.getBillingMonth(), month))
                .filter(s -> year == null || Objects.equals(s.getBillingYear(), year))
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    public List<SubscriptionResponse> getOverdueSubscriptions() {
        LocalDate today = LocalDate.now();
        List<Subscription> overdueList = subscriptionRepository.findAll().stream()
                .filter(s -> "OVERDUE".equalsIgnoreCase(s.getStatus()) ||
                        ("UNPAID".equalsIgnoreCase(s.getStatus()) && s.getDueDate() != null && s.getDueDate().isBefore(today)))
                .collect(Collectors.toList());

        return overdueList.stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public int generateMonthlySubscriptionsForAllSchools(Integer month, Integer year, BigDecimal defaultAmount) {
        List<School> schools = schoolRepository.findAll();
        BigDecimal amount = (defaultAmount != null && defaultAmount.compareTo(BigDecimal.ZERO) > 0)
                ? defaultAmount
                : new BigDecimal("1500.00");
        LocalDate dueDate = YearMonth.of(year, month).atEndOfMonth();

        int generated = 0;
        for (School school : schools) {
            try {
                com.schoolpay.util.TenantContext.setCurrentSchoolId(school.getId());
                if ("TERMINATED".equalsIgnoreCase(school.getSubscriptionStatus())) {
                    continue;
                }

                if (subscriptionRepository.findBySchoolIdAndBillingMonthAndBillingYear(school.getId(), month, year).isPresent()) {
                    continue;
                }

                Subscription subscription = Subscription.builder()
                        .school(school)
                        .amount(amount)
                        .status("UNPAID")
                        .billingMonth(month)
                        .billingYear(year)
                        .dueDate(dueDate)
                        .build();

                subscriptionRepository.save(subscription);
                generated++;
            } finally {
                com.schoolpay.util.TenantContext.clear();
            }
        }

        return generated;
    }

    @Transactional
    public int checkAndUpdateOverdue() {
        LocalDate today = LocalDate.now();
        List<Subscription> unpaidOverdue = subscriptionRepository.findByStatusAndDueDateBefore("UNPAID", today);

        int count = 0;
        for (Subscription sub : unpaidOverdue) {
            try {
                if (sub.getSchool() != null) {
                    com.schoolpay.util.TenantContext.setCurrentSchoolId(sub.getSchool().getId());
                }
                markSubscriptionOverdue(sub.getId());
                count++;
            } catch (Exception e) {
                log.error("Failed to mark subscription {} overdue: {}", sub.getId(), e.getMessage());
            } finally {
                com.schoolpay.util.TenantContext.clear();
            }
        }
        return count;
    }

    public SubscriptionResponse getCurrentSubscription(Long schoolId, Integer month, Integer year) {
        return subscriptionRepository.findBySchoolIdAndBillingMonthAndBillingYear(schoolId, month, year)
                .map(this::toResponse)
                .orElseGet(() -> {
                    School school = schoolRepository.findById(schoolId).orElse(null);
                    return SubscriptionResponse.builder()
                            .schoolId(schoolId)
                            .schoolName(school != null ? school.getName() : "")
                            .amount(new BigDecimal("1500.00"))
                            .status("UNPAID")
                            .billingMonth(month)
                            .billingYear(year)
                            .billingPeriod(getBillingPeriod(month, year))
                            .dueDate(YearMonth.of(year, month).atEndOfMonth())
                            .build();
                });
    }

    public SubscriptionSummary getSubscriptionSummary() {
        List<School> schools = schoolRepository.findAll();
        int totalSchools = schools.size();
        int activeSchools = 0;
        int trialSchools = 0;
        int inactiveSchools = 0;

        for (School s : schools) {
            String status = s.getSubscriptionStatus();
            if ("ACTIVE".equalsIgnoreCase(status)) {
                activeSchools++;
            } else if ("TRIAL".equalsIgnoreCase(status)) {
                trialSchools++;
            } else if ("INACTIVE".equalsIgnoreCase(status)) {
                inactiveSchools++;
            }
        }

        LocalDate now = LocalDate.now();
        int curMonth = now.getMonthValue();
        int curYear = now.getYear();

        List<Subscription> allSubscriptions = subscriptionRepository.findAll();

        int paidThisMonth = 0;
        int unpaidThisMonth = 0;
        int overdueCount = 0;
        BigDecimal revenueThisMonth = BigDecimal.ZERO;
        BigDecimal revenueAllTime = BigDecimal.ZERO;

        for (Subscription s : allSubscriptions) {
            boolean isCurrentMonth = Objects.equals(s.getBillingMonth(), curMonth) && Objects.equals(s.getBillingYear(), curYear);

            if ("PAID".equalsIgnoreCase(s.getStatus())) {
                revenueAllTime = revenueAllTime.add(s.getAmount());
                if (isCurrentMonth) {
                    paidThisMonth++;
                    revenueThisMonth = revenueThisMonth.add(s.getAmount());
                }
            } else if ("UNPAID".equalsIgnoreCase(s.getStatus())) {
                if (isCurrentMonth) {
                    unpaidThisMonth++;
                }
                if (s.getDueDate() != null && s.getDueDate().isBefore(now)) {
                    overdueCount++;
                }
            } else if ("OVERDUE".equalsIgnoreCase(s.getStatus())) {
                overdueCount++;
            }
        }

        return SubscriptionSummary.builder()
                .totalSchools(totalSchools)
                .activeSchools(activeSchools)
                .trialSchools(trialSchools)
                .inactiveSchools(inactiveSchools)
                .paidThisMonth(paidThisMonth)
                .unpaidThisMonth(unpaidThisMonth)
                .overdueCount(overdueCount)
                .totalRevenueThisMonth(revenueThisMonth)
                .totalRevenueAllTime(revenueAllTime)
                .currentMonth(curMonth)
                .currentYear(curYear)
                .currentMonthName(Month.of(curMonth).getDisplayName(TextStyle.FULL, Locale.ENGLISH))
                .build();
    }

    public String getBillingPeriod(Integer month, Integer year) {
        if (month == null || year == null) return "";
        return Month.of(month).getDisplayName(TextStyle.FULL, Locale.ENGLISH) + " " + year;
    }

    public List<MonthlyRevenueItem> getRevenueByMonth(Integer year) {
        int targetYear = year != null ? year : LocalDate.now().getYear();
        List<Subscription> yearSubs = subscriptionRepository.findByBillingYear(targetYear);

        List<MonthlyRevenueItem> result = new ArrayList<>();
        for (int m = 1; m <= 12; m++) {
            final int monthVal = m;
            List<Subscription> monthSubs = yearSubs.stream()
                    .filter(s -> Objects.equals(s.getBillingMonth(), monthVal))
                    .collect(Collectors.toList());

            BigDecimal totalRevenue = BigDecimal.ZERO;
            int paidSchools = 0;
            int unpaidSchools = 0;
            int overdueSchools = 0;

            for (Subscription s : monthSubs) {
                if ("PAID".equalsIgnoreCase(s.getStatus())) {
                    paidSchools++;
                    if (s.getAmount() != null) {
                        totalRevenue = totalRevenue.add(s.getAmount());
                    }
                } else if ("UNPAID".equalsIgnoreCase(s.getStatus())) {
                    unpaidSchools++;
                } else if ("OVERDUE".equalsIgnoreCase(s.getStatus())) {
                    overdueSchools++;
                }
            }

            result.add(MonthlyRevenueItem.builder()
                    .month(monthVal)
                    .year(targetYear)
                    .monthName(Month.of(monthVal).getDisplayName(TextStyle.FULL, Locale.ENGLISH))
                    .totalRevenue(totalRevenue)
                    .paidSchools(paidSchools)
                    .unpaidSchools(unpaidSchools)
                    .overdueSchools(overdueSchools)
                    .build());
        }
        return result;
    }

    public SubscriptionResponse toResponse(Subscription s) {
        return SubscriptionResponse.builder()
                .id(s.getId())
                .schoolId(s.getSchool() != null ? s.getSchool().getId() : null)
                .schoolName(s.getSchool() != null ? s.getSchool().getName() : "")
                .amount(s.getAmount())
                .status(s.getStatus())
                .billingMonth(s.getBillingMonth())
                .billingYear(s.getBillingYear())
                .billingPeriod(getBillingPeriod(s.getBillingMonth(), s.getBillingYear()))
                .paidAt(s.getPaidAt())
                .dueDate(s.getDueDate())
                .notes(s.getNotes())
                .createdAt(s.getCreatedAt())
                .build();
    }

    @Transactional
    public SchoolResponse startTrial(Long schoolId) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        LocalDate trialEnd = LocalDate.now().plusDays(30);
        school.setSubscriptionEndDate(trialEnd);
        school.setSubscriptionStatus("TRIAL");
        school = schoolRepository.save(school);

        if (schoolService != null) {
            schoolService.evictSchoolCache(school.getId());
        }

        if (notificationCenterService != null) {
            try {
                notificationCenterService.createNotification(
                        school.getId(),
                        "TRIAL_STARTED",
                        "Free Trial Started",
                        String.format("Your 30-day free trial has started! Trial ends on %s.",
                                trialEnd.format(DateTimeFormatter.ofPattern("MMMM d, yyyy"))),
                        school.getId(),
                        "SCHOOL"
                );
            } catch (Exception e) {
                log.warn("Failed to create trial started notification: {}", e.getMessage());
            }
        }

        return SchoolResponse.builder()
                .id(school.getId())
                .name(school.getName())
                .logoUrl(school.getLogoUrl())
                .address(school.getAddress())
                .phone(school.getPhone())
                .subscriptionStatus(school.getSubscriptionStatus())
                .subscriptionEndDate(school.getSubscriptionEndDate())
                .createdAt(school.getCreatedAt())
                .build();
    }

    public TrialStatusResponse getTrialStatus(Long schoolId) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        if (!"TRIAL".equalsIgnoreCase(school.getSubscriptionStatus())) {
            return null;
        }

        LocalDate now = LocalDate.now();
        LocalDate endDate = school.getSubscriptionEndDate() != null ? school.getSubscriptionEndDate() : now;
        long daysBetween = ChronoUnit.DAYS.between(now, endDate);
        long daysRemaining = Math.max(0, daysBetween);
        boolean isExpired = endDate.isBefore(now);

        String message;
        if (isExpired) {
            long daysAgo = Math.max(0, ChronoUnit.DAYS.between(endDate, now));
            message = String.format("Trial expired %d day%s ago", daysAgo, daysAgo == 1 ? "" : "s");
        } else {
            message = String.format("Trial ends in %d day%s", daysRemaining, daysRemaining == 1 ? "" : "s");
        }

        return TrialStatusResponse.builder()
                .schoolId(school.getId())
                .schoolName(school.getName())
                .trialEndDate(school.getSubscriptionEndDate())
                .daysRemaining(daysRemaining)
                .isExpired(isExpired)
                .message(message)
                .build();
    }

    public void convertTrialToPaid(Long schoolId, Long subscriptionId) {
        log.info("School {} converted from TRIAL to PAID subscription {}", schoolId, subscriptionId);
    }
}
