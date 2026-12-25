package com.schoolpay.service;

import com.schoolpay.dto.PagedResponse;
import com.schoolpay.dto.CreateStudentRequest;
import com.schoolpay.dto.StudentResponse;
import com.schoolpay.dto.UpdateStudentRequest;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.dto.FeeStatusItem;
import com.schoolpay.dto.PaymentResponse;
import com.schoolpay.dto.StudentFeeStatusResponse;
import com.schoolpay.model.FeeType;
import com.schoolpay.model.Payment;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.repository.FeeTypeRepository;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.util.AuditDiff;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.Month;
import java.time.format.TextStyle;
import java.util.*;
import java.util.stream.Collectors;

@Service
@com.schoolpay.annotation.CrossTenantAccess(reason = "Performs cross-tenant detection in findStudentScoped to trigger security audit on tenant mismatch")
public class StudentService {

    private final SchoolRepository schoolRepository;
    private final StudentRepository studentRepository;
    private final FeeTypeRepository feeTypeRepository;
    private final PaymentRepository paymentRepository;
    private final NotificationCenterService notificationCenterService;

    @Autowired(required = false)
    private AuditLogService auditLogService;

    @Autowired(required = false)
    private com.schoolpay.util.SecurityUtil securityUtil;

    @Autowired(required = false)
    private com.schoolpay.util.InputSanitizer inputSanitizer;

    @Autowired(required = false)
    private ChargeQueryService chargeQueryService;

    @Autowired
    public StudentService(
            SchoolRepository schoolRepository,
            StudentRepository studentRepository,
            FeeTypeRepository feeTypeRepository,
            PaymentRepository paymentRepository,
            @Autowired(required = false) NotificationCenterService notificationCenterService) {
        this.schoolRepository = schoolRepository;
        this.studentRepository = studentRepository;
        this.feeTypeRepository = feeTypeRepository;
        this.paymentRepository = paymentRepository;
        this.notificationCenterService = notificationCenterService;
    }

    public StudentService(
            SchoolRepository schoolRepository,
            StudentRepository studentRepository,
            FeeTypeRepository feeTypeRepository,
            PaymentRepository paymentRepository) {
        this(schoolRepository, studentRepository, feeTypeRepository, paymentRepository, null);
    }

    public StudentResponse createStudent(CreateStudentRequest request, Long schoolId) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        // Sanitize inputs
        String fullName = inputSanitizer != null ? inputSanitizer.sanitizeName(request.getFullName()) : request.getFullName();
        String grade = inputSanitizer != null ? inputSanitizer.sanitizeGrade(request.getGrade()) : request.getGrade();
        String parentName = inputSanitizer != null ? inputSanitizer.sanitizeName(request.getParentName()) : request.getParentName();
        String parentPhone = inputSanitizer != null ? inputSanitizer.sanitizePhone(request.getParentPhone()) : request.getParentPhone();

        Student student = Student.builder()
                .school(school)
                .fullName(fullName)
                .grade(grade)
                .parentName(parentName)
                .parentPhone(parentPhone)
                .hasBus(request.getHasBus() != null ? request.getHasBus() : false)
                .isActive(true)
                .build();

        Student saved = studentRepository.save(student);

        if (notificationCenterService != null) {
            notificationCenterService.createNotification(
                schoolId,
                "STUDENT_ADDED",
                "New Student Added",
                String.format("%s (Grade %s) has been added",
                    saved.getFullName(),
                    saved.getGrade()),
                saved.getId(),
                "STUDENT"
            );
        }

        StudentResponse response = mapToResponse(saved);
        if (auditLogService != null) {
            String actorPhone = null;
            String actorRole = "SCHOOL_ADMIN";
            Long actorId = null;
            try {
                if (securityUtil != null) {
                    actorPhone = securityUtil.getCurrentPhone();
                    actorRole = securityUtil.getCurrentRole();
                    actorId = securityUtil.getCurrentAdminId();
                }
            } catch (Exception ignored) {}

            auditLogService.logStudentAction(
                actorPhone, actorRole, actorId, schoolId,
                "STUDENT_CREATED", saved.getId(),
                null, Map.of("studentId", saved.getId()), "system"
            );
        }

        return response;
    }


    @Transactional(readOnly = true)
    public List<StudentResponse> getActiveStudentsBySchool(Long schoolId) {
        return studentRepository.findBySchoolIdAndIsActiveTrue(schoolId)
                .stream()
                .sorted((s1, s2) -> s1.getFullName().compareToIgnoreCase(s2.getFullName()))
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public PagedResponse<StudentResponse> getActiveStudents(
            Long schoolId,
            int page,
            int size,
            String search) {

        Pageable pageable = PageRequest.of(
            page, size, 
            Sort.by("fullName").ascending());

        Page<Student> studentPage;

        if (search != null && !search.isBlank()) {
            studentPage = studentRepository
                .searchActiveStudents(
                    schoolId, search.trim(), pageable);
        } else {
            studentPage = studentRepository
                .findBySchoolIdAndIsActiveTrue(
                    schoolId, pageable);
        }

        Page<StudentResponse> responsePage = 
            studentPage.map(this::toResponse);

        return PagedResponse.from(responsePage);
    }

    public StudentResponse toResponse(Student student) {
        return mapToResponse(student);
    }

    public StudentResponse getStudentById(Long studentId, Long schoolId) {
        Student student = findStudentScoped(studentId, schoolId);
        return mapToResponse(student);
    }

    public StudentResponse updateStudent(Long studentId, UpdateStudentRequest request, Long schoolId) {
        Student student = findStudentScoped(studentId, schoolId);

        Map<String, Object> beforeMap = new HashMap<>();
        Map<String, Object> afterMap = new HashMap<>();

        if (request.getFullName() != null && !request.getFullName().equals(student.getFullName())) {
            beforeMap.put("fullName", student.getFullName());
            afterMap.put("fullName", request.getFullName());
            student.setFullName(request.getFullName());
        }
        if (request.getGrade() != null && !request.getGrade().equals(student.getGrade())) {
            beforeMap.put("grade", student.getGrade());
            afterMap.put("grade", request.getGrade());
            student.setGrade(request.getGrade());
        }
        if (request.getParentName() != null && !Objects.equals(request.getParentName(), student.getParentName())) {
            beforeMap.put("parentName", "[REDACTED]");
            afterMap.put("parentName", "[CHANGED]");
            student.setParentName(request.getParentName());
        }
        if (request.getParentPhone() != null && !request.getParentPhone().equals(student.getParentPhone())) {
            beforeMap.put("parentPhone", "[REDACTED]");
            afterMap.put("parentPhone", "[CHANGED]");
            student.setParent(null);
            student.setParentPhone(request.getParentPhone());
        }
        if (request.getHasBus() != null && !Objects.equals(request.getHasBus(), student.getHasBus())) {
            beforeMap.put("hasBus", student.getHasBus());
            afterMap.put("hasBus", request.getHasBus());
            student.setHasBus(request.getHasBus());
        }

        Student saved = studentRepository.save(student);

        // Only log if something actually changed
        if (auditLogService != null && !beforeMap.isEmpty()) {
            String actorPhone = null;
            String actorRole = "SCHOOL_ADMIN";
            Long actorId = null;
            try {
                if (securityUtil != null) {
                    actorPhone = securityUtil.getCurrentPhone();
                    actorRole = securityUtil.getCurrentRole();
                    actorId = securityUtil.getCurrentAdminId();
                }
            } catch (Exception ignored) {}

            auditLogService.logStudentAction(
                actorPhone, actorRole, actorId, schoolId,
                "STUDENT_UPDATED", studentId,
                beforeMap, afterMap, "system");
        }

        return mapToResponse(saved);
    }

    public StudentResponse deactivateStudent(Long studentId, Long schoolId) {
        Student student = findStudentScoped(studentId, schoolId);

        student.setIsActive(false);
        student.setParent(null);
        Student saved = studentRepository.save(student);

        if (auditLogService != null) {
            String actorPhone = null;
            String actorRole = "SCHOOL_ADMIN";
            Long actorId = null;
            try {
                if (securityUtil != null) {
                    actorPhone = securityUtil.getCurrentPhone();
                    actorRole = securityUtil.getCurrentRole();
                    actorId = securityUtil.getCurrentAdminId();
                }
            } catch (Exception ignored) {}

            auditLogService.logStudentAction(
                actorPhone, actorRole, actorId, schoolId,
                "STUDENT_DEACTIVATED", studentId,
                AuditDiff.before("isActive", true),
                AuditDiff.after("isActive", false),
                "system"
            );
        }

        return mapToResponse(saved);
    }

    public StudentResponse reactivateStudent(Long studentId, Long schoolId) {
        Student student = findStudentScoped(studentId, schoolId);
        student.setIsActive(true);
        Student saved = studentRepository.save(student);

        if (auditLogService != null) {
            String actorPhone = null;
            String actorRole = "SCHOOL_ADMIN";
            Long actorId = null;
            try {
                if (securityUtil != null) {
                    actorPhone = securityUtil.getCurrentPhone();
                    actorRole = securityUtil.getCurrentRole();
                    actorId = securityUtil.getCurrentAdminId();
                }
            } catch (Exception ignored) {}

            auditLogService.logStudentAction(
                actorPhone, actorRole, actorId, schoolId,
                "STUDENT_REACTIVATED", studentId,
                AuditDiff.before("isActive", false),
                AuditDiff.after("isActive", true),
                "system"
            );
        }

        return mapToResponse(saved);
    }

    @Transactional(readOnly = true)
    public StudentFeeStatusResponse getStudentFeeStatus(Long studentId, Long schoolId) {
        if (chargeQueryService != null) {
            return chargeQueryService.getStudentFeeStatus(studentId, schoolId, null, null);
        }

        Student student = findStudentScoped(studentId, schoolId);

        LocalDate now = LocalDate.now();
        int currentMonth = now.getMonthValue();
        int currentYear = now.getYear();
        String currentMonthName = Month.of(currentMonth).getDisplayName(TextStyle.FULL, Locale.ENGLISH);

        List<FeeType> activeFeeTypes = feeTypeRepository.findBySchoolIdAndIsActiveTrue(schoolId);
        boolean hasBus = Boolean.TRUE.equals(student.getHasBus());

        // Filter fee types by student bus eligibility
        List<FeeType> relevantFeeTypes = activeFeeTypes.stream()
                .filter(ft -> hasBus || !"BUS".equalsIgnoreCase(ft.getType()))
                .collect(Collectors.toList());

        List<Payment> allStudentPayments = paymentRepository.findByStudentId(studentId);

        List<FeeStatusItem> currentMonthFees = new ArrayList<>();
        BigDecimal totalOwedThisMonth = BigDecimal.ZERO;
        BigDecimal totalPaidThisMonth = BigDecimal.ZERO;

        for (FeeType ft : relevantFeeTypes) {
            BigDecimal amount = ft.getAmount() != null ? ft.getAmount() : BigDecimal.ZERO;
            totalOwedThisMonth = totalOwedThisMonth.add(amount);

            Optional<Payment> paidPaymentOpt = allStudentPayments.stream()
                    .filter(p -> "PAID".equalsIgnoreCase(p.getStatus())
                            && p.getMonth() != null && p.getMonth() == currentMonth
                            && p.getYear() != null && p.getYear() == currentYear
                            && p.getFeeType() != null && p.getFeeType().getId().equals(ft.getId()))
                    .findFirst();

            if (paidPaymentOpt.isPresent()) {
                Payment paidPayment = paidPaymentOpt.get();
                totalPaidThisMonth = totalPaidThisMonth.add(paidPayment.getAmount() != null ? paidPayment.getAmount() : amount);
                currentMonthFees.add(FeeStatusItem.builder()
                        .feeTypeId(ft.getId())
                        .feeTypeName(ft.getName())
                        .feeTypeCategory(ft.getType() != null ? ft.getType() : "TUITION")
                        .amount(amount)
                        .baseAmount(amount)
                        .discountAmount(BigDecimal.ZERO)
                        .lateFeeAmount(BigDecimal.ZERO)
                        .amountDue(amount)
                        .amountPaid(paidPayment.getAmount() != null ? paidPayment.getAmount() : amount)
                        .balance(BigDecimal.ZERO)
                        .earlyDiscountAmount(BigDecimal.ZERO)
                        .status("PAID")
                        .paidAt(paidPayment.getPaidAt())
                        .paymentId(paidPayment.getId())
                        .academicYear(ft.getAcademicYear())
                        .build());
            } else {
                currentMonthFees.add(FeeStatusItem.builder()
                        .feeTypeId(ft.getId())
                        .feeTypeName(ft.getName())
                        .feeTypeCategory(ft.getType() != null ? ft.getType() : "TUITION")
                        .amount(amount)
                        .baseAmount(amount)
                        .discountAmount(BigDecimal.ZERO)
                        .lateFeeAmount(BigDecimal.ZERO)
                        .amountDue(amount)
                        .amountPaid(BigDecimal.ZERO)
                        .balance(amount)
                        .earlyDiscountAmount(BigDecimal.ZERO)
                        .status("UNPAID")
                        .paidAt(null)
                        .paymentId(null)
                        .academicYear(ft.getAcademicYear())
                        .build());
            }
        }

        boolean fullyPaidThisMonth = !currentMonthFees.isEmpty()
                && currentMonthFees.stream().allMatch(item -> "PAID".equals(item.getStatus()));

        List<PaymentResponse> paymentHistory = allStudentPayments.stream()
                .sorted(Comparator
                        .comparing(Payment::getYear, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(Payment::getMonth, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(Payment::getPaidAt, Comparator.nullsLast(Comparator.reverseOrder())))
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
                .currentMonth(currentMonth)
                .currentYear(currentYear)
                .currentMonthName(currentMonthName)
                .currentMonthFees(currentMonthFees)
                .totalOwedThisMonth(totalOwedThisMonth)
                .totalPaidThisMonth(totalPaidThisMonth)
                .fullyPaidThisMonth(fullyPaidThisMonth)
                .paymentHistory(paymentHistory)
                .totalPaidAllTime(totalPaidAllTime)
                .totalPaymentsCount(totalPaymentsCount)
                .build();
    }

    private Student findStudentScoped(Long studentId, Long schoolId) {
        return studentRepository.findByIdAndSchoolId(studentId, schoolId)
                .orElseGet(() -> {
                    Student s = studentRepository.findById(studentId).orElse(null);
                    if (s != null) {
                        verifyTenant(s, schoolId);
                        return s;
                    }
                    throw new ResourceNotFoundException("Student not found");
                });
    }

    private void verifyTenant(Student student, Long schoolId) {
        Long studentSchoolId = student.getSchool() != null ? student.getSchool().getId() : null;
        if (studentSchoolId == null || !studentSchoolId.equals(schoolId)) {
            throw new TenantAccessException("Access denied for this student");
        }
    }

    private StudentResponse mapToResponse(Student student) {
        return StudentResponse.builder()
                .id(student.getId())
                .schoolId(student.getSchool() != null ? student.getSchool().getId() : null)
                .schoolName(student.getSchool() != null ? student.getSchool().getName() : null)
                .fullName(student.getFullName())
                .grade(student.getGrade())
                .parentName(student.getParentName())
                .parentPhone(student.getParentPhone())
                .hasBus(student.getHasBus())
                .isActive(student.getIsActive())
                .createdAt(student.getCreatedAt())
                .build();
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
                .amount(p.getAmount())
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
}
