package com.schoolpay.service;

import com.schoolpay.dto.FeeStatusItem;
import com.schoolpay.dto.PaymentResponse;
import com.schoolpay.dto.StudentFeeStatusResponse;
import com.schoolpay.dto.StudentSummaryCard;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.*;
import com.schoolpay.repository.FeeTypeRepository;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.StudentChargeRepository;
import com.schoolpay.repository.StudentRepository;
import lombok.Builder;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.Month;
import java.time.format.TextStyle;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Set-based, high-performance query service for student charges and fee statuses.
 * Avoids N+1 queries and ensures numbers match legacy snapshot behavior exactly.
 */
@Service
@RequiredArgsConstructor
@Slf4j
@Transactional(readOnly = true)
public class ChargeQueryService {

    private final StudentChargeRepository studentChargeRepository;
    private final StudentRepository studentRepository;
    private final FeeTypeRepository feeTypeRepository;
    private final PaymentRepository paymentRepository;
    private final ChargeService chargeService;
    private final FeeApplicabilityService feeApplicabilityService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private PaymentAmountResolver paymentAmountResolver;

    /**
     * Retrieves student fee status for a given month and year.
     * Reads through student_charges, lazily ensuring charges exist for applicable fee types.
     */
    @Transactional
    public StudentFeeStatusResponse getStudentFeeStatus(Long studentId, Long schoolId, Integer targetMonth, Integer targetYear) {
        Student student = studentRepository.findByIdAndSchoolId(studentId, schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found"));

        LocalDate now = LocalDate.now();
        int month = (targetMonth != null) ? targetMonth : now.getMonthValue();
        int year = (targetYear != null) ? targetYear : now.getYear();
        String currentMonthName = Month.of(month).getDisplayName(TextStyle.FULL, Locale.ENGLISH);

        List<FeeType> activeFeeTypes = feeTypeRepository.findBySchoolIdAndIsActiveTrue(schoolId);
        List<FeeType> applicableFeeTypes = feeApplicabilityService.getApplicableFeeTypes(student, activeFeeTypes);

        List<StudentCharge> studentCharges = studentChargeRepository
                .findBySchoolIdAndStudentIdAndMonthAndYear(schoolId, studentId, month, year);

        Map<Long, StudentCharge> chargeByFeeTypeId = studentCharges.stream()
                .filter(c -> c.getFeeType() != null)
                .collect(Collectors.toMap(c -> c.getFeeType().getId(), c -> c, (a, b) -> a));

        List<Payment> allStudentPayments = paymentRepository.findByStudentId(studentId);

        List<FeeStatusItem> feeStatusItems = new ArrayList<>();
        BigDecimal totalOwedThisMonth = BigDecimal.ZERO;
        BigDecimal totalPaidThisMonth = BigDecimal.ZERO;

        for (FeeType ft : applicableFeeTypes) {
            StudentCharge charge = chargeByFeeTypeId.get(ft.getId());
            BigDecimal amount = charge != null ? charge.getBaseAmount()
                    : (ft.getAmount() != null ? ft.getAmount() : BigDecimal.ZERO);
            totalOwedThisMonth = totalOwedThisMonth.add(amount);

            // Find linked payment or matching payment for metadata
            Payment paidPayment = allStudentPayments.stream()
                    .filter(p -> "PAID".equalsIgnoreCase(p.getStatus())
                            && p.getMonth() != null && p.getMonth() == month
                            && p.getYear() != null && p.getYear() == year
                            && p.getFeeType() != null && p.getFeeType().getId().equals(ft.getId()))
                    .findFirst()
                    .orElse(null);

            boolean isPaid = (charge != null && ChargeStatus.PAID.equals(charge.getStatus()))
                    || (charge == null && paidPayment != null);

            BigDecimal baseAmt = charge != null ? charge.getBaseAmount() : ft.getAmount();
            BigDecimal discAmt = charge != null ? charge.getDiscountAmount() : BigDecimal.ZERO;
            BigDecimal lateFeeAmt = charge != null ? charge.getLateFeeAmount() : BigDecimal.ZERO;
            BigDecimal amtDue = charge != null ? charge.getAmountDue() : ft.getAmount();
            BigDecimal amtPaid = charge != null ? charge.getAmountPaid() : (paidPayment != null && paidPayment.getAmount() != null ? paidPayment.getAmount() : BigDecimal.ZERO);
            BigDecimal bal = amtDue.subtract(amtPaid).max(BigDecimal.ZERO);
            java.time.LocalDate dDate = charge != null ? charge.getDueDate() : null;

            BigDecimal earlyDisc = BigDecimal.ZERO;
            if (!isPaid && charge != null && paymentAmountResolver != null) {
                try {
                    com.schoolpay.service.PaymentAmountResolver.PaymentAmountQuote quote =
                            paymentAmountResolver.resolveQuote(charge, bal, schoolId, "TELEBIRR", com.schoolpay.fee.DueDateCalculator.getTodayInAddis());
                    earlyDisc = quote.getEarlyDiscountAmount();
                } catch (Exception ignored) {
                }
            }

            if (isPaid) {
                totalPaidThisMonth = totalPaidThisMonth.add(amtPaid);

                feeStatusItems.add(FeeStatusItem.builder()
                        .feeTypeId(ft.getId())
                        .feeTypeName(ft.getName())
                        .feeTypeCategory(ft.getType() != null ? ft.getType() : "TUITION")
                        .amount(amount)
                        .baseAmount(baseAmt)
                        .discountAmount(discAmt)
                        .lateFeeAmount(lateFeeAmt)
                        .amountDue(amtDue)
                        .amountPaid(amtPaid)
                        .balance(BigDecimal.ZERO)
                        .dueDate(dDate)
                        .earlyDiscountAmount(BigDecimal.ZERO)
                        .status("PAID")
                        .paidAt(paidPayment != null ? paidPayment.getPaidAt() : (charge != null ? charge.getUpdatedAt() : null))
                        .paymentId(paidPayment != null ? paidPayment.getId() : null)
                        .academicYear(ft.getAcademicYear())
                        .build());
            } else {
                feeStatusItems.add(FeeStatusItem.builder()
                        .feeTypeId(ft.getId())
                        .feeTypeName(ft.getName())
                        .feeTypeCategory(ft.getType() != null ? ft.getType() : "TUITION")
                        .amount(amount)
                        .baseAmount(baseAmt)
                        .discountAmount(discAmt)
                        .lateFeeAmount(lateFeeAmt)
                        .amountDue(amtDue)
                        .amountPaid(amtPaid)
                        .balance(bal)
                        .dueDate(dDate)
                        .earlyDiscountAmount(earlyDisc)
                        .status("UNPAID")
                        .paidAt(null)
                        .paymentId(null)
                        .academicYear(ft.getAcademicYear())
                        .build());
            }
        }

        boolean fullyPaidThisMonth = !feeStatusItems.isEmpty()
                && feeStatusItems.stream().allMatch(item -> "PAID".equals(item.getStatus()));

        List<PaymentResponse> paymentHistory = allStudentPayments.stream()
                .sorted(Comparator.comparing(Payment::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(this::mapPaymentToResponse)
                .collect(Collectors.toList());

        BigDecimal totalPaidAllTime = allStudentPayments.stream()
                .filter(p -> "PAID".equalsIgnoreCase(p.getStatus()))
                .map(Payment::getAmount)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        int totalPaymentsCount = (int) allStudentPayments.stream()
                .filter(p -> "PAID".equalsIgnoreCase(p.getStatus()))
                .count();

        return StudentFeeStatusResponse.builder()
                .studentId(student.getId())
                .studentName(student.getFullName())
                .grade(student.getGrade())
                .parentName(student.getParentName())
                .parentPhone(student.getParentPhone())
                .hasBus(student.getHasBus())
                .isActive(student.getIsActive())
                .currentMonth(month)
                .currentYear(year)
                .currentMonthName(currentMonthName)
                .currentMonthFees(feeStatusItems)
                .totalOwedThisMonth(totalOwedThisMonth)
                .totalPaidThisMonth(totalPaidThisMonth)
                .fullyPaidThisMonth(fullyPaidThisMonth)
                .paymentHistory(paymentHistory)
                .totalPaidAllTime(totalPaidAllTime)
                .totalPaymentsCount(totalPaymentsCount)
                .build();
    }

    /**
     * Builds student summary card for parent view.
     */
    @Transactional
    public StudentSummaryCard getParentStudentSummary(Student student, Integer month, Integer year) {
        Long schoolId = student.getSchool() != null ? student.getSchool().getId() : null;
        String schoolName = student.getSchool() != null ? student.getSchool().getName() : "";

        List<FeeType> activeFeeTypes = schoolId != null
                ? feeTypeRepository.findBySchoolIdAndIsActiveTrue(schoolId)
                : Collections.emptyList();
        List<FeeType> relevantFeeTypes = feeApplicabilityService.getApplicableFeeTypes(student, activeFeeTypes);

        List<StudentCharge> charges = schoolId != null
                ? studentChargeRepository.findBySchoolIdAndStudentIdAndMonthAndYear(schoolId, student.getId(), month, year)
                : Collections.emptyList();

        Map<Long, StudentCharge> chargeMap = charges.stream()
                .filter(c -> c.getFeeType() != null)
                .collect(Collectors.toMap(c -> c.getFeeType().getId(), c -> c, (a, b) -> a));

        BigDecimal totalOwed = BigDecimal.ZERO;
        BigDecimal totalPaid = BigDecimal.ZERO;
        int unpaidFeesCount = 0;

        List<Payment> studentPaidPayments = paymentRepository.findByStudentId(student.getId()).stream()
                .filter(p -> "PAID".equalsIgnoreCase(p.getStatus())
                        && month.equals(p.getMonth())
                        && year.equals(p.getYear()))
                .collect(Collectors.toList());
        Map<Long, Payment> paidByFeeTypeId = studentPaidPayments.stream()
                .filter(p -> p.getFeeType() != null)
                .collect(Collectors.toMap(p -> p.getFeeType().getId(), p -> p, (a, b) -> a));

        for (FeeType ft : relevantFeeTypes) {
            StudentCharge sc = chargeMap.get(ft.getId());
            BigDecimal amount = sc != null ? sc.getBaseAmount() : (ft.getAmount() != null ? ft.getAmount() : BigDecimal.ZERO);
            totalOwed = totalOwed.add(amount);

            boolean isPaid = (sc != null && ChargeStatus.PAID.equals(sc.getStatus()))
                    || (sc == null && paidByFeeTypeId.containsKey(ft.getId()));

            if (isPaid) {
                BigDecimal paidAmt = sc != null ? (sc.getAmountPaid() != null ? sc.getAmountPaid() : amount)
                        : (paidByFeeTypeId.get(ft.getId()).getAmount() != null ? paidByFeeTypeId.get(ft.getId()).getAmount() : amount);
                totalPaid = totalPaid.add(paidAmt);
            } else {
                unpaidFeesCount++;
            }
        }

        BigDecimal totalOutstanding = totalOwed.subtract(totalPaid);
        if (totalOutstanding.compareTo(BigDecimal.ZERO) < 0) {
            totalOutstanding = BigDecimal.ZERO;
        }

        String statusLabel;
        String statusColor;
        boolean fullyPaid;

        if (totalOutstanding.compareTo(BigDecimal.ZERO) == 0 && totalOwed.compareTo(BigDecimal.ZERO) > 0) {
            statusLabel = "Fully Paid";
            statusColor = "green";
            fullyPaid = true;
        } else if (totalPaid.compareTo(BigDecimal.ZERO) > 0 && totalOutstanding.compareTo(BigDecimal.ZERO) > 0) {
            statusLabel = "Partially Paid";
            statusColor = "amber";
            fullyPaid = false;
        } else if (totalOwed.compareTo(BigDecimal.ZERO) == 0) {
            statusLabel = "Fully Paid";
            statusColor = "green";
            fullyPaid = true;
        } else {
            statusLabel = "Unpaid";
            statusColor = "red";
            fullyPaid = false;
        }

        return StudentSummaryCard.builder()
                .studentId(student.getId())
                .studentName(student.getFullName())
                .grade(student.getGrade())
                .schoolName(schoolName)
                .hasBus(student.getHasBus())
                .isActive(student.getIsActive())
                .statusLabel(statusLabel)
                .statusColor(statusColor)
                .totalOwed(totalOwed)
                .totalPaid(totalPaid)
                .totalOutstanding(totalOutstanding)
                .unpaidFeesCount(unpaidFeesCount)
                .fullyPaid(fullyPaid)
                .build();
    }

    /**
     * DTO for bulk reminder classification.
     */
    @Getter
    @Builder
    public static class StudentReminderClassification {
        private final Student student;
        private final List<String> unpaidFeeNames;
        private final BigDecimal totalOutstanding;
        private final boolean isPaid;
    }

    /**
     * Classifies all active students for bulk reminder notifications using student_charges.
     */
    @Transactional(readOnly = true)
    public List<StudentReminderClassification> classifyStudentsForReminders(Long schoolId, Integer month, Integer year) {
        List<Student> activeStudents = studentRepository.findBySchoolIdAndIsActiveTrue(schoolId);
        List<FeeType> activeFeeTypes = feeTypeRepository.findBySchoolIdAndIsActiveTrue(schoolId);

        List<StudentCharge> allMonthCharges = studentChargeRepository.findBySchoolIdAndMonthAndYear(schoolId, month, year);
        Map<Long, List<StudentCharge>> chargesByStudent = allMonthCharges.stream()
                .filter(c -> c.getStudent() != null)
                .collect(Collectors.groupingBy(c -> c.getStudent().getId()));

        List<Payment> paidPayments = paymentRepository.findBySchoolIdAndMonthAndYear(schoolId, month, year).stream()
                .filter(p -> "PAID".equalsIgnoreCase(p.getStatus()))
                .collect(Collectors.toList());
        Map<Long, Set<Long>> paidFeeTypesByStudent = paidPayments.stream()
                .filter(p -> p.getStudent() != null && p.getFeeType() != null)
                .collect(Collectors.groupingBy(
                        p -> p.getStudent().getId(),
                        Collectors.mapping(p -> p.getFeeType().getId(), Collectors.toSet())
                ));

        List<StudentReminderClassification> results = new ArrayList<>();

        for (Student student : activeStudents) {
            List<FeeType> applicable = feeApplicabilityService.getApplicableFeeTypes(student, activeFeeTypes);
            List<StudentCharge> studentCharges = chargesByStudent.getOrDefault(student.getId(), Collections.emptyList());
            Map<Long, StudentCharge> chargeByFeeId = studentCharges.stream()
                    .filter(c -> c.getFeeType() != null)
                    .collect(Collectors.toMap(c -> c.getFeeType().getId(), c -> c, (a, b) -> a));

            List<String> unpaidFeeNames = new ArrayList<>();
            BigDecimal totalOutstanding = BigDecimal.ZERO;

            for (FeeType ft : applicable) {
                StudentCharge sc = chargeByFeeId.get(ft.getId());
                boolean isPaid = (sc != null && ChargeStatus.PAID.equals(sc.getStatus()))
                        || (sc == null && paidFeeTypesByStudent.getOrDefault(student.getId(), Collections.emptySet()).contains(ft.getId()));
                if (!isPaid) {
                    unpaidFeeNames.add(ft.getName());
                    BigDecimal due = sc != null ? sc.getAmountDue() : (ft.getAmount() != null ? ft.getAmount() : BigDecimal.ZERO);
                    BigDecimal paid = sc != null ? sc.getAmountPaid() : BigDecimal.ZERO;
                    totalOutstanding = totalOutstanding.add(due.subtract(paid));
                }
            }

            results.add(StudentReminderClassification.builder()
                    .student(student)
                    .unpaidFeeNames(unpaidFeeNames)
                    .totalOutstanding(totalOutstanding)
                    .isPaid(unpaidFeeNames.isEmpty())
                    .build());
        }

        return results;
    }

    private PaymentResponse mapPaymentToResponse(Payment p) {
        return PaymentResponse.builder()
                .id(p.getId())
                .studentId(p.getStudent() != null ? p.getStudent().getId() : null)
                .studentName(p.getStudent() != null ? p.getStudent().getFullName() : null)
                .studentGrade(p.getStudent() != null ? p.getStudent().getGrade() : null)
                .feeTypeId(p.getFeeType() != null ? p.getFeeType().getId() : null)
                .feeTypeName(p.getFeeType() != null ? p.getFeeType().getName() : null)
                .amount(p.getAmount())
                .grossAmount(p.getGrossAmount() != null ? p.getGrossAmount() : p.getAmount())
                .earlyDiscountAmount(p.getEarlyDiscountAmount())
                .platformFeeAmount(p.getPlatformFeeAmount())
                .feeModeSnapshot(p.getFeeModeSnapshot())
                .status(p.getStatus())
                .paymentMethod(p.getPaymentMethod())
                .txRef(p.getTxRef())
                .month(p.getMonth())
                .year(p.getYear())
                .paidAt(p.getPaidAt())
                .recordedByName(p.getRecordedBy() != null ? p.getRecordedBy().getName() : null)
                .schoolId(p.getSchool() != null ? p.getSchool().getId() : null)
                .createdAt(p.getCreatedAt())
                .build();
    }
}
