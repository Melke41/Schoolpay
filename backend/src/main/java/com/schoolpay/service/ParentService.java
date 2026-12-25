package com.schoolpay.service;

import com.schoolpay.dto.*;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.model.*;
import com.schoolpay.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.Month;
import java.time.format.TextStyle;
import java.util.*;
import java.util.stream.Collectors;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

@Service
@RequiredArgsConstructor
@com.schoolpay.annotation.CrossTenantAccess(reason = "Parent portal accesses linked students across potentially different schools")
public class ParentService {

    private final ParentRepository parentRepository;
    private final StudentRepository studentRepository;
    private final FeeTypeRepository feeTypeRepository;
    private final PaymentRepository paymentRepository;
    private final StudentService studentService;
    private final BCryptPasswordEncoder passwordEncoder;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private AuditLogService auditLogService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ChargeQueryService chargeQueryService;

    @Transactional(readOnly = true)
    public ParentDashboardResponse getParentDashboard(Long parentId) {
        Parent parent = parentRepository.findById(parentId)
                .orElseThrow(() -> new ResourceNotFoundException("Parent not found"));

        LocalDate now = LocalDate.now();
        int currentMonth = now.getMonthValue();
        int currentYear = now.getYear();
        String currentMonthName = Month.of(currentMonth).getDisplayName(TextStyle.FULL, Locale.ENGLISH);

        List<Student> students = studentRepository.findByParentIdAndIsActiveTrue(parentId);
        List<StudentSummaryCard> studentCards = new ArrayList<>();

        BigDecimal totalOutstandingAllStudents = BigDecimal.ZERO;
        BigDecimal totalPaidThisMonthAllStudents = BigDecimal.ZERO;

        for (Student student : students) {
            if (chargeQueryService != null) {
                StudentSummaryCard card = chargeQueryService.getParentStudentSummary(student, currentMonth, currentYear);
                studentCards.add(card);
                totalOutstandingAllStudents = totalOutstandingAllStudents.add(card.getTotalOutstanding());
                totalPaidThisMonthAllStudents = totalPaidThisMonthAllStudents.add(card.getTotalPaid());
                continue;
            }

            Long schoolId = student.getSchool() != null ? student.getSchool().getId() : null;
            String schoolName = student.getSchool() != null ? student.getSchool().getName() : "";

            List<FeeType> activeFeeTypes = schoolId != null
                    ? feeTypeRepository.findBySchoolIdAndIsActiveTrue(schoolId)
                    : Collections.emptyList();

            boolean hasBus = Boolean.TRUE.equals(student.getHasBus());
            List<FeeType> relevantFeeTypes = activeFeeTypes.stream()
                    .filter(ft -> hasBus || !"BUS".equalsIgnoreCase(ft.getType()))
                    .collect(Collectors.toList());

            List<Payment> studentPayments = paymentRepository.findByStudentId(student.getId());

            BigDecimal totalOwed = BigDecimal.ZERO;
            BigDecimal totalPaid = BigDecimal.ZERO;
            int unpaidFeesCount = 0;

            for (FeeType ft : relevantFeeTypes) {
                BigDecimal amount = ft.getAmount() != null ? ft.getAmount() : BigDecimal.ZERO;
                totalOwed = totalOwed.add(amount);

                boolean isPaid = studentPayments.stream().anyMatch(p ->
                        "PAID".equalsIgnoreCase(p.getStatus())
                                && p.getMonth() != null && p.getMonth() == currentMonth
                                && p.getYear() != null && p.getYear() == currentYear
                                && p.getFeeType() != null && p.getFeeType().getId().equals(ft.getId())
                );

                if (isPaid) {
                    totalPaid = totalPaid.add(amount);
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

            totalOutstandingAllStudents = totalOutstandingAllStudents.add(totalOutstanding);
            totalPaidThisMonthAllStudents = totalPaidThisMonthAllStudents.add(totalPaid);

            studentCards.add(StudentSummaryCard.builder()
                    .studentId(student.getId())
                    .studentName(student.getFullName())
                    .grade(student.getGrade())
                    .schoolName(schoolName)
                    .hasBus(hasBus)
                    .isActive(student.getIsActive())
                    .totalOwed(totalOwed)
                    .totalPaid(totalPaid)
                    .totalOutstanding(totalOutstanding)
                    .fullyPaid(fullyPaid)
                    .unpaidFeesCount(unpaidFeesCount)
                    .statusLabel(statusLabel)
                    .statusColor(statusColor)
                    .build());
        }

        return ParentDashboardResponse.builder()
                .parentId(parent.getId())
                .parentName(parent.getName())
                .phone(parent.getPhone())
                .currentMonth(currentMonth)
                .currentYear(currentYear)
                .currentMonthName(currentMonthName)
                .students(studentCards)
                .totalOutstandingAllStudents(totalOutstandingAllStudents)
                .totalPaidThisMonthAllStudents(totalPaidThisMonthAllStudents)
                .build();
    }

    @Transactional
    public StudentFeeStatusResponse getStudentFeeStatus(Long studentId, Long parentId) {
        parentRepository.findById(parentId)
                .orElseThrow(() -> new ResourceNotFoundException("Parent not found"));

        Student student = studentRepository.findById(studentId)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found"));

        if (student.getParent() == null || !student.getParent().getId().equals(parentId)) {
            throw new TenantAccessException("You do not have access to this student");
        }

        Long schoolId = student.getSchool() != null ? student.getSchool().getId() : null;
        return studentService.getStudentFeeStatus(studentId, schoolId);
    }

    @Transactional(readOnly = true)
    public List<PaymentResponse> getStudentPaymentHistory(Long studentId, Long parentId) {
        parentRepository.findById(parentId)
                .orElseThrow(() -> new ResourceNotFoundException("Parent not found"));

        Student student = studentRepository.findById(studentId)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found"));

        if (student.getParent() == null || !student.getParent().getId().equals(parentId)) {
            throw new TenantAccessException("You do not have access to this student");
        }

        List<Payment> payments = paymentRepository.findByStudentId(studentId);
        return payments.stream()
                .sorted(Comparator
                        .comparing(Payment::getYear, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(Payment::getMonth, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(Payment::getPaidAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(this::mapPaymentToResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public ParentProfileResponse getParentProfile(Long parentId) {
        Parent parent = parentRepository.findById(parentId)
                .orElseThrow(() -> new ResourceNotFoundException("Parent not found"));

        List<Student> students = studentRepository.findByParentIdAndIsActiveTrue(parentId);
        List<LinkedStudentInfo> studentInfos = students.stream()
                .map(s -> LinkedStudentInfo.builder()
                        .studentId(s.getId())
                        .studentName(s.getFullName())
                        .grade(s.getGrade())
                        .schoolId(s.getSchool() != null ? s.getSchool().getId() : null)
                        .schoolName(s.getSchool() != null ? s.getSchool().getName() : null)
                        .hasBus(s.getHasBus())
                        .isActive(s.getIsActive())
                        .build())
                .collect(Collectors.toList());

        List<Long> studentIds = students.stream()
                .map(Student::getId)
                .filter(Objects::nonNull)
                .collect(Collectors.toList());

        BigDecimal totalPaidAllTime = BigDecimal.ZERO;
        int totalPaymentsCount = 0;
        if (!studentIds.isEmpty()) {
            BigDecimal sum = paymentRepository.sumPaidAmountByStudentIds(studentIds);
            totalPaidAllTime = sum != null ? sum : BigDecimal.ZERO;
            totalPaymentsCount = (int) paymentRepository.countPaidByStudentIds(studentIds);
        }

        return ParentProfileResponse.builder()
                .id(parent.getId())
                .name(parent.getName())
                .phone(parent.getPhone())
                .preferredLanguage(parent.getPreferredLanguage() != null ? parent.getPreferredLanguage() : "en")
                .role("PARENT")
                .isActive(parent.getIsActive())
                .createdAt(parent.getCreatedAt())
                .students(studentInfos)
                .totalPaidAllTime(totalPaidAllTime)
                .totalPaymentsCount(totalPaymentsCount)
                .build();
    }

    @Transactional
    public ParentProfileResponse updateParentName(Long parentId, String name) {
        if (name == null || name.trim().isEmpty()) {
            throw new RuntimeException("Name cannot be empty");
        }
        Parent parent = parentRepository.findById(parentId)
                .orElseThrow(() -> new ResourceNotFoundException("Parent not found"));
        parent.setName(name.trim());
        parentRepository.save(parent);
        return getParentProfile(parentId);
    }

    @Transactional
    public void changeParentPin(Long parentId, ChangePinRequest request) {
        Parent parent = parentRepository.findById(parentId)
                .orElseThrow(() -> new ResourceNotFoundException("Parent not found"));

        if (!passwordEncoder.matches(request.getCurrentPin(), parent.getPinHash())) {
            throw new RuntimeException("Current PIN is incorrect");
        }

        if (request.getNewPin().equals(request.getCurrentPin())) {
            throw new RuntimeException("New PIN must be different from current PIN");
        }

        if (!request.getNewPin().equals(request.getConfirmPin())) {
            throw new RuntimeException("New PIN and confirm PIN do not match");
        }

        if (request.getNewPin() == null || !request.getNewPin().matches("\\d{4}")) {
            throw new RuntimeException("New PIN must be exactly 4 digits");
        }

        parent.setPinHash(passwordEncoder.encode(request.getNewPin()));
        parentRepository.save(parent);

        if (auditLogService != null) {
            auditLogService.log(
                parent.getPhone(), "PARENT", parentId, null,
                "PIN_CHANGED", "AUTH", null,
                com.schoolpay.util.AuditDiff.before("pin", "[REDACTED]"),
                com.schoolpay.util.AuditDiff.after("pin", "[CHANGED]"),
                "system", "Parent PIN changed",
                true, null);
        }
    }

    @Transactional(readOnly = true)
    public List<PaymentResponse> getAllParentPayments(Long parentId, Long studentId) {
        parentRepository.findById(parentId)
                .orElseThrow(() -> new ResourceNotFoundException("Parent not found"));

        List<Student> students = studentRepository.findByParentIdAndIsActiveTrue(parentId);
        Set<Long> allowedStudentIds = students.stream().map(Student::getId).collect(Collectors.toSet());

        List<Payment> payments;
        if (studentId != null) {
            if (!allowedStudentIds.contains(studentId)) {
                throw new TenantAccessException("You do not have access to this student");
            }
            payments = paymentRepository.findByStudentId(studentId);
        } else {
            payments = new ArrayList<>();
            for (Student s : students) {
                payments.addAll(paymentRepository.findByStudentId(s.getId()));
            }
        }

        return payments.stream()
                .sorted(Comparator
                        .comparing(Payment::getYear, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(Payment::getMonth, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(Payment::getPaidAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(this::mapPaymentToResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<MonthlyTrendItem> getYearlySummary(Long parentId, Integer year) {
        parentRepository.findById(parentId)
                .orElseThrow(() -> new ResourceNotFoundException("Parent not found"));

        List<Student> students = studentRepository.findByParentIdAndIsActiveTrue(parentId);
        List<Payment> allPayments = new ArrayList<>();
        for (Student s : students) {
            allPayments.addAll(paymentRepository.findByStudentId(s.getId()));
        }

        List<MonthlyTrendItem> result = new ArrayList<>();
        for (int m = 1; m <= 12; m++) {
            final int currentMonth = m;
            List<Payment> monthPayments = allPayments.stream()
                    .filter(p -> "PAID".equalsIgnoreCase(p.getStatus()))
                    .filter(p -> p.getYear() != null && p.getYear().equals(year))
                    .filter(p -> p.getMonth() != null && p.getMonth().equals(currentMonth))
                    .collect(Collectors.toList());

            BigDecimal total = monthPayments.stream()
                    .map(Payment::getAmount)
                    .filter(Objects::nonNull)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            String monthName = Month.of(m).getDisplayName(TextStyle.FULL, Locale.ENGLISH);

            result.add(MonthlyTrendItem.builder()
                    .month(m)
                    .year(year)
                    .monthName(monthName)
                    .totalCollected(total)
                    .paymentCount(monthPayments.size())
                    .build());
        }

        return result;
    }

    @Transactional(readOnly = true)
    public List<PaymentResponse> searchPayments(Long parentId, String query) {
        parentRepository.findById(parentId)
                .orElseThrow(() -> new ResourceNotFoundException("Parent not found"));

        if (query == null || query.trim().isEmpty()) {
            return Collections.emptyList();
        }

        String lowerQuery = query.trim().toLowerCase();

        List<Student> students = studentRepository.findByParentIdAndIsActiveTrue(parentId);
        List<Payment> allPayments = new ArrayList<>();
        for (Student s : students) {
            allPayments.addAll(paymentRepository.findByStudentId(s.getId()));
        }

        return allPayments.stream()
                .filter(p -> {
                    boolean studentMatch = p.getStudent() != null
                            && p.getStudent().getFullName() != null
                            && p.getStudent().getFullName().toLowerCase().contains(lowerQuery);
                    boolean feeMatch = p.getFeeType() != null
                            && p.getFeeType().getName() != null
                            && p.getFeeType().getName().toLowerCase().contains(lowerQuery);
                    return studentMatch || feeMatch;
                })
                .sorted(Comparator
                        .comparing(Payment::getPaidAt, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(Payment::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(this::mapPaymentToResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public PaymentResponse getPaymentDetails(Long paymentId, Long parentId) {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment not found"));

        if (payment.getStudent() == null || payment.getStudent().getParent() == null
                || !payment.getStudent().getParent().getId().equals(parentId)) {
            throw new TenantAccessException("You do not have access to this payment");
        }

        return mapPaymentToResponse(payment);
    }

    @Transactional(readOnly = true)
    public PagedResponse<PaymentResponse> getPaymentHistory(
            Long parentId,
            int page,
            int size,
            Long studentId, Integer month, Integer year, boolean includePending) {

        Parent parent = parentRepository
            .findById(parentId)
            .orElseThrow(() -> 
                new ResourceNotFoundException(
                    "Parent not found"));

        List<Long> studentIds = (parent.getStudents() != null && !parent.getStudents().isEmpty())
            ? parent.getStudents().stream().map(Student::getId).collect(Collectors.toList())
            : studentRepository.findByParentId(parentId).stream().map(Student::getId).collect(Collectors.toList());

        if (studentIds.isEmpty()) {
            return PagedResponse.from(Page.empty());
        }

        Pageable pageable = PageRequest.of(page, size);

        Page<Payment> paymentPage = paymentRepository
            .findParentPaymentHistory(
                studentIds, studentId, month, year, includePending, pageable);

        Page<PaymentResponse> responsePage = 
            paymentPage.map(this::toPaymentResponse);

        return PagedResponse.from(responsePage);
    }

    public PaymentResponse toPaymentResponse(Payment payment) {
        return mapPaymentToResponse(payment);
    }

    private PaymentResponse mapPaymentToResponse(Payment p) {
        return PaymentResponse.builder()
                .id(p.getId())
                .studentId(p.getStudent() != null ? p.getStudent().getId() : null)
                .studentName(p.getStudent() != null ? p.getStudent().getFullName() : null)
                .studentGrade(p.getStudent() != null ? p.getStudent().getGrade() : null)
                .feeTypeId(p.getFeeType() != null ? p.getFeeType().getId() : null)
                .feeTypeName(p.getFeeType() != null ? p.getFeeType().getName() : null)
                .schoolId(p.getSchool() != null ? p.getSchool().getId() : null)
                .schoolName(p.getSchool() != null ? p.getSchool().getName() : null)
                .parentName(p.getStudent() != null && p.getStudent().getParent() != null ? p.getStudent().getParent().getName() : null)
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
                // Parent-facing history does not need to load the staff account.
                .recordedByName(p.getRecordedBy() != null ? "School office" : null)
                .createdAt(p.getCreatedAt())
                .build();
    }
}
