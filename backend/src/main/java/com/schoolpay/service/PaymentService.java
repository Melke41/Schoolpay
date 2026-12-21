package com.schoolpay.service;

import com.schoolpay.dto.PagedResponse;
import com.schoolpay.dto.PaymentResponse;
import com.schoolpay.dto.PaymentSummaryResponse;
import com.schoolpay.dto.RecordCashPaymentRequest;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.model.Admin;
import com.schoolpay.model.CalendarType;
import com.schoolpay.model.FeeType;
import com.schoolpay.model.Payment;
import com.schoolpay.model.Student;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.repository.FeeTypeRepository;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.util.EthiopianCalendarUtil;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.Month;
import java.time.format.TextStyle;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.stream.Collectors;

@Service
@com.schoolpay.annotation.CrossTenantAccess(reason = "Performs cross-tenant detection in findStudentScoped/findFeeTypeScoped and getPaymentById")
public class PaymentService {

    private final PaymentRepository paymentRepository;
    private final StudentRepository studentRepository;
    private final FeeTypeRepository feeTypeRepository;
    private final AdminRepository adminRepository;
    private final NotificationService notificationService;
    private final NotificationCenterService notificationCenterService;
    private final AuditLogService auditLogService;

    @Autowired(required = false)
    private com.schoolpay.util.InputSanitizer inputSanitizer;

    @Autowired(required = false)
    private com.schoolpay.monitoring.SchoolPayMetrics schoolPayMetrics;

    @Autowired(required = false)
    private DashboardService dashboardService;

    @Autowired(required = false)
    private PaymentStateMachine paymentStateMachine;

    @Autowired(required = false)
    private ChargeService chargeService;

    @Autowired(required = false)
    private PaymentAmountResolver paymentAmountResolver;

    @Autowired
    public PaymentService(
            PaymentRepository paymentRepository,
            StudentRepository studentRepository,
            FeeTypeRepository feeTypeRepository,
            AdminRepository adminRepository,
            NotificationService notificationService,
            @Autowired(required = false) NotificationCenterService notificationCenterService,
            @Autowired(required = false) AuditLogService auditLogService) {
        this.paymentRepository = paymentRepository;
        this.studentRepository = studentRepository;
        this.feeTypeRepository = feeTypeRepository;
        this.adminRepository = adminRepository;
        this.notificationService = notificationService;
        this.notificationCenterService = notificationCenterService;
        this.auditLogService = auditLogService;
    }

    public PaymentService(
            PaymentRepository paymentRepository,
            StudentRepository studentRepository,
            FeeTypeRepository feeTypeRepository,
            AdminRepository adminRepository,
            NotificationService notificationService) {
        this(paymentRepository, studentRepository, feeTypeRepository, adminRepository, notificationService, null, null);
    }

    @Transactional(readOnly = true)
    public com.schoolpay.dto.CashPaymentPreviewResponse previewCashPayment(RecordCashPaymentRequest request, Long schoolId) {
        if (inputSanitizer != null) {
            inputSanitizer.validateMonth(request.getMonth());
            inputSanitizer.validateYear(request.getYear());
        }

        Student student = findStudentScoped(request.getStudentId(), schoolId);
        FeeType feeType = findFeeTypeScoped(request.getFeeTypeId(), schoolId);

        if (Boolean.FALSE.equals(feeType.getIsActive())) {
            throw new RuntimeException("Fee type is not active");
        }

        com.schoolpay.model.StudentCharge charge = null;
        if (chargeService != null) {
            charge = chargeService.ensureCharge(
                    student.getSchool().getId(), student.getId(), feeType.getId(), request.getMonth(), request.getYear());
        }

        BigDecimal baseAmount = feeType.getAmount();
        BigDecimal discountAmount = BigDecimal.ZERO;
        BigDecimal lateFeeAmount = BigDecimal.ZERO;
        BigDecimal amountDue = feeType.getAmount();
        BigDecimal amountPaid = BigDecimal.ZERO;
        BigDecimal balance = feeType.getAmount();
        java.time.LocalDate dueDate = null;

        BigDecimal paymentAmount;
        BigDecimal earlyDiscountAmount = BigDecimal.ZERO;
        BigDecimal platformFeeAmount = BigDecimal.ZERO;
        BigDecimal grossAmount;

        if (paymentAmountResolver != null && charge != null) {
            baseAmount = charge.getBaseAmount();
            discountAmount = charge.getDiscountAmount();
            lateFeeAmount = charge.getLateFeeAmount();
            amountDue = charge.getAmountDue();
            amountPaid = charge.getAmountPaid();
            balance = amountDue.subtract(amountPaid);
            dueDate = charge.getDueDate();

            PaymentAmountResolver.PaymentAmountQuote quote = paymentAmountResolver.resolveQuote(
                    charge, request.getAmount(), student.getSchool().getId(), "CASH", com.schoolpay.fee.DueDateCalculator.getTodayInAddis());
            paymentAmount = quote.getPrincipalAmount();
            earlyDiscountAmount = quote.getEarlyDiscountAmount();
            platformFeeAmount = quote.getPlatformFeeAmount();
            grossAmount = quote.getGrossAmount();
        } else if (charge != null) {
            baseAmount = charge.getBaseAmount();
            discountAmount = charge.getDiscountAmount();
            lateFeeAmount = charge.getLateFeeAmount();
            amountDue = charge.getAmountDue();
            amountPaid = charge.getAmountPaid();
            balance = amountDue.subtract(amountPaid);
            dueDate = charge.getDueDate();

            paymentAmount = request.getAmount() != null ? request.getAmount() : balance;
            grossAmount = paymentAmount;
        } else {
            paymentAmount = request.getAmount() != null ? request.getAmount() : feeType.getAmount();
            grossAmount = paymentAmount;
        }

        return com.schoolpay.dto.CashPaymentPreviewResponse.builder()
                .studentId(student.getId())
                .studentName(student.getFullName())
                .feeTypeId(feeType.getId())
                .feeTypeName(feeType.getName())
                .month(request.getMonth())
                .year(request.getYear())
                .baseAmount(baseAmount)
                .discountAmount(discountAmount)
                .lateFeeAmount(lateFeeAmount)
                .amountDue(amountDue)
                .amountPaid(amountPaid)
                .balance(balance)
                .dueDate(dueDate)
                .principalAmount(paymentAmount)
                .earlyDiscountAmount(earlyDiscountAmount)
                .platformFeeAmount(platformFeeAmount)
                .grossAmount(grossAmount)
                .earlyDiscountApplied(earlyDiscountAmount != null && earlyDiscountAmount.compareTo(BigDecimal.ZERO) > 0)
                .build();
    }

    @Transactional(rollbackFor = Exception.class)
    public PaymentResponse recordCashPayment(RecordCashPaymentRequest request, Long schoolId, Long adminId) {
        if (inputSanitizer != null) {
            inputSanitizer.validateMonth(request.getMonth());
            inputSanitizer.validateYear(request.getYear());
        }

        Student student = findStudentScoped(request.getStudentId(), schoolId);
        FeeType feeType = findFeeTypeScoped(request.getFeeTypeId(), schoolId);

        if (Boolean.FALSE.equals(feeType.getIsActive())) {
            throw new RuntimeException("Fee type is not active");
        }

        com.schoolpay.model.StudentCharge charge = null;
        if (chargeService != null) {
            charge = chargeService.ensureCharge(
                    student.getSchool().getId(), student.getId(), feeType.getId(), request.getMonth(), request.getYear());
        }

        BigDecimal paymentAmount;
        BigDecimal earlyDiscountAmount = BigDecimal.ZERO;
        BigDecimal platformFeeAmount = BigDecimal.ZERO;
        BigDecimal grossAmount;
        String feeModeSnapshot = "NONE";
        BigDecimal feePercentSnapshot = BigDecimal.ZERO;
        BigDecimal feeFlatSnapshot = BigDecimal.ZERO;

        if (paymentAmountResolver != null && charge != null) {
            PaymentAmountResolver.PaymentAmountQuote quote = paymentAmountResolver.resolveQuote(
                    charge, request.getAmount(), student.getSchool().getId(), "CASH", com.schoolpay.fee.DueDateCalculator.getTodayInAddis());
            paymentAmount = quote.getPrincipalAmount();
            earlyDiscountAmount = quote.getEarlyDiscountAmount();
            platformFeeAmount = quote.getPlatformFeeAmount();
            grossAmount = quote.getGrossAmount();
            feeModeSnapshot = quote.getFeeModeSnapshot();
            feePercentSnapshot = quote.getFeePercentSnapshot();
            feeFlatSnapshot = quote.getFeeFlatSnapshot();
        } else if (charge != null) {
            BigDecimal outstanding = charge.getAmountDue().subtract(charge.getAmountPaid());
            if (outstanding.compareTo(BigDecimal.ZERO) <= 0
                    || com.schoolpay.model.ChargeStatus.PAID.equals(charge.getStatus())
                    || com.schoolpay.model.ChargeStatus.WAIVED.equals(charge.getStatus())
                    || com.schoolpay.model.ChargeStatus.CANCELLED.equals(charge.getStatus())) {
                throw new RuntimeException("Payment already recorded for student in this month");
            }
            paymentAmount = request.getAmount() != null ? request.getAmount() : outstanding;
            grossAmount = paymentAmount;
        } else {
            boolean alreadyPaid = paymentRepository.existsByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(
                    student.getId(), feeType.getId(), request.getMonth(), request.getYear(), "PAID"
            );
            if (alreadyPaid) {
                throw new RuntimeException("Payment already recorded for student in this month");
            }
            paymentAmount = request.getAmount() != null ? request.getAmount() : feeType.getAmount();
            grossAmount = paymentAmount;
        }

        Admin admin = null;
        if (adminId != null) {
            admin = adminRepository.findById(adminId).orElse(null);
        }

        Payment payment = Payment.builder()
                .student(student)
                .feeType(feeType)
                .school(student.getSchool())
                .charge(charge)
                .amount(paymentAmount)
                .earlyDiscountAmount(earlyDiscountAmount)
                .platformFeeAmount(platformFeeAmount)
                .grossAmount(grossAmount)
                .feeModeSnapshot(feeModeSnapshot)
                .feePercentSnapshot(feePercentSnapshot)
                .feeFlatSnapshot(feeFlatSnapshot)
                .status("PENDING")
                .paymentMethod("CASH")
                .txRef(null)
                .paidAt(null)
                .month(request.getMonth())
                .year(request.getYear())
                .recordedBy(admin)
                .build();

        Payment pending = paymentRepository.save(payment);
        Payment saved;
        if (paymentStateMachine != null) {
            saved = paymentStateMachine.transition(pending, com.schoolpay.model.PaymentStatus.PAID,
                    com.schoolpay.model.PaymentTransitionSource.ADMIN, "Cash payment recorded by admin ID: " + adminId);
        } else {
            throw new IllegalStateException("PaymentStateMachine is required to process payment transitions");
        }

        if (schoolPayMetrics != null) {
            schoolPayMetrics.recordPayment("CASH", payment.getAmount());
        }

        // Notify parent of cash payment recorded
        if (student.getParent() != null && student.getParent().getPhone() != null) {
            CalendarType calType = student.getSchool() != null && student.getSchool().getCalendarType() != null
                    ? student.getSchool().getCalendarType()
                    : CalendarType.ETHIOPIAN;
            String period = EthiopianCalendarUtil.formatPeriod(request.getMonth(), request.getYear(), calType, "en");
            BigDecimal remainingBalance = null;
            if (saved.getCharge() != null) {
                remainingBalance = saved.getCharge().getAmountDue().subtract(saved.getCharge().getAmountPaid()).max(BigDecimal.ZERO);
            }
            notificationService.sendPaymentConfirmation(
                student.getParent().getPhone(),
                student.getFullName(),
                payment.getAmount(),
                feeType.getName(),
                period,
                "CASH-" + saved.getId(),
                remainingBalance
            );
        }

        if (notificationCenterService != null) {
            notificationCenterService.createNotification(
                schoolId,
                "PAYMENT_RECEIVED",
                "Payment Received",
                String.format("%s paid ETB %.2f for %s",
                    student.getFullName(),
                    payment.getAmount(),
                    feeType.getName()),
                saved.getId(),
                "PAYMENT"
            );
        }

        if (auditLogService != null) {
            String adminPhone = admin != null ? admin.getPhone() : null;
            auditLogService.logPayment(
                adminPhone,
                "SCHOOL_ADMIN",
                adminId,
                schoolId,
                saved.getId(),
                "Cash payment recorded: ETB " + payment.getAmount() + " for " + student.getFullName(),
                "system"
            );
        }

        if (dashboardService != null) {
            dashboardService.evictDashboardCache(schoolId);
        }

        return mapToResponse(saved);
    }

    public PagedResponse<PaymentResponse> getPaymentsBySchool(
            Long schoolId,
            Integer month,
            Integer year,
            int page,
            int size) {

        Pageable pageable = PageRequest.of(page, size);

        Page<Payment> paymentPage;

        if (month != null && year != null) {
            paymentPage = paymentRepository
                .findBySchoolIdAndMonthAndYearOrderByPaidAtDesc(
                    schoolId, month, year, pageable);
        } else {
            paymentPage = paymentRepository
                .findBySchoolIdOrderByPaidAtDesc(
                    schoolId, pageable);
        }

        Page<PaymentResponse> responsePage = 
            paymentPage.map(this::toResponse);

        return PagedResponse.from(responsePage);
    }


    public PaymentResponse toResponse(Payment payment) {
        return mapToResponse(payment);
    }

    public PaymentResponse getPaymentById(Long paymentId, Long schoolId) {
        Payment payment = paymentRepository.findByIdAndSchoolId(paymentId, schoolId)
                .orElseGet(() -> {
                    paymentRepository.findById(paymentId).ifPresent(p -> {
                        if (p.getSchool() == null || !p.getSchool().getId().equals(schoolId)) {
                            throw new TenantAccessException("Access denied for this payment");
                        }
                    });
                    throw new ResourceNotFoundException("Payment not found");
                });
        return mapToResponse(payment);
    }

    public List<PaymentResponse> getPaymentsByStudent(Long studentId, Long schoolId) {
        Student student = findStudentScoped(studentId, schoolId);

        List<Payment> payments = paymentRepository.findByStudentIdAndSchoolId(studentId, schoolId);
        return payments.stream()
                .sorted((p1, p2) -> {
                    int yearComp = Integer.compare(p2.getYear() != null ? p2.getYear() : 0, p1.getYear() != null ? p1.getYear() : 0);
                    if (yearComp != 0) return yearComp;
                    return Integer.compare(p2.getMonth() != null ? p2.getMonth() : 0, p1.getMonth() != null ? p1.getMonth() : 0);
                })
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public PaymentSummaryResponse getMonthlyPaymentSummary(Long schoolId, Integer month, Integer year) {
        long count = 0L;
        BigDecimal total = BigDecimal.ZERO;

        if (month != null && year != null) {
            List<Object[]> results = paymentRepository.getMonthlySummaryAggregated(schoolId, month, year);
            if (results != null && !results.isEmpty() && results.get(0) != null) {
                Object[] row = results.get(0);
                if (row.length > 0 && row[0] instanceof Number) {
                    count = ((Number) row[0]).longValue();
                }
                if (row.length > 1 && row[1] instanceof BigDecimal) {
                    total = (BigDecimal) row[1];
                } else if (row.length > 1 && row[1] instanceof Number) {
                    total = BigDecimal.valueOf(((Number) row[1]).doubleValue());
                }
            }
        }

        return PaymentSummaryResponse.builder()
                .month(month)
                .year(year)
                .totalPaidCount(count)
                .totalAmountCollected(total)
                .schoolId(schoolId)
                .build();
    }

    private PaymentResponse mapToResponse(Payment p) {
        return PaymentResponse.builder()
                .id(p.getId())
                .studentId(p.getStudent() != null ? p.getStudent().getId() : null)
                .studentName(p.getStudent() != null ? p.getStudent().getFullName() : null)
                .studentGrade(p.getStudent() != null ? p.getStudent().getGrade() : null)
                .feeTypeId(p.getFeeType() != null ? p.getFeeType().getId() : null)
                .feeTypeName(p.getFeeType() != null ? p.getFeeType().getName() : null)
                .schoolId(p.getSchool() != null ? p.getSchool().getId() : null)
                .amount(p.getAmount())
                .grossAmount(p.getGrossAmount() != null ? p.getGrossAmount() : p.getAmount())
                .earlyDiscountAmount(p.getEarlyDiscountAmount())
                .platformFeeAmount(p.getPlatformFeeAmount())
                .feeModeSnapshot(p.getFeeModeSnapshot())
                .status(p.getStatus())
                .paymentMethod(p.getPaymentMethod())
                .txRef(p.getTxRef())
                .paidAt(p.getPaidAt())
                .month(p.getMonth())
                .year(p.getYear())
                .recordedByName(p.getRecordedBy() != null ? p.getRecordedBy().getName() : null)
                .createdAt(p.getCreatedAt())
                .build();
    }

    private Student findStudentScoped(Long studentId, Long schoolId) {
        return studentRepository.findByIdAndSchoolId(studentId, schoolId)
                .orElseGet(() -> {
                    Student s = studentRepository.findById(studentId).orElse(null);
                    if (s != null) {
                        if (s.getSchool() == null || !s.getSchool().getId().equals(schoolId)) {
                            throw new TenantAccessException("Access denied for this student");
                        }
                        return s;
                    }
                    throw new ResourceNotFoundException("Student not found");
                });
    }

    private FeeType findFeeTypeScoped(Long feeTypeId, Long schoolId) {
        return feeTypeRepository.findByIdAndSchoolId(feeTypeId, schoolId)
                .orElseGet(() -> {
                    FeeType f = feeTypeRepository.findById(feeTypeId).orElse(null);
                    if (f != null) {
                        if (f.getSchool() == null || !f.getSchool().getId().equals(schoolId)) {
                            throw new TenantAccessException("Access denied for this fee type");
                        }
                        return f;
                    }
                    throw new ResourceNotFoundException("Fee type not found");
                });
    }

    @Transactional(readOnly = true)
    public List<com.schoolpay.dto.DailyCollection> dailyCollections(Long schoolId, java.time.LocalDate day) {
        // paidAt is stored as JVM-local wall time by PaymentStateMachine.
        var addis = java.time.ZoneId.of("Africa/Addis_Ababa");
        var storage = java.time.ZoneId.systemDefault();
        var start = day.atStartOfDay(addis).withZoneSameInstant(storage).toLocalDateTime();
        var end = day.plusDays(1).atStartOfDay(addis).withZoneSameInstant(storage).toLocalDateTime();
        return paymentRepository.dailyCollections(Objects.requireNonNull(schoolId), start, end);
    }
}
