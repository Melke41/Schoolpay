package com.schoolpay.service;

import com.schoolpay.config.PaymentConfig;
import com.schoolpay.dto.InitiatePaymentRequest;
import com.schoolpay.dto.PaymentInitResponse;
import com.schoolpay.dto.PaymentResponse;
import com.schoolpay.dto.WebhookPayload;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.model.FeeType;
import com.schoolpay.model.Parent;
import com.schoolpay.model.Payment;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.repository.FeeTypeRepository;
import com.schoolpay.repository.ParentRepository;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.util.TxRefGenerator;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;
import java.math.BigDecimal;

import java.time.LocalDateTime;
import com.schoolpay.annotation.CrossTenantAccess;

@Service
@RequiredArgsConstructor
@CrossTenantAccess(reason = "Parent payment initiation across schools; authorized via parent ownership check")
public class TelebirrPaymentService {

    private static final Logger log = LoggerFactory.getLogger(TelebirrPaymentService.class);

    private final PaymentConfig paymentConfig;
    private final PaymentRepository paymentRepository;
    private final StudentRepository studentRepository;
    private final FeeTypeRepository feeTypeRepository;
    private final ParentRepository parentRepository;
    private final TxRefGenerator txRefGenerator;
    private final NotificationService notificationService;
    private final NotificationCenterService notificationCenterService;

    @Autowired(required = false)
    private com.schoolpay.gateway.TelebirrGatewayAdapter telebirrGatewayAdapter;

    @Autowired(required = false)
    private com.schoolpay.monitoring.SchoolPayMetrics schoolPayMetrics;

    @Autowired(required = false)
    private DashboardService dashboardService;

    @Autowired(required = false)
    private ChargeService chargeService;

    @Autowired(required = false)
    private PaymentAmountResolver paymentAmountResolver;

    @Transactional
    public PaymentInitResponse initiatePayment(InitiatePaymentRequest request, Long parentId) {
        if (!paymentConfig.isTelebirrEnabled()) {
            throw new IllegalStateException("Telebirr direct checkout is currently disabled. Please pay using Chapa.");
        }
        Parent parent = parentRepository.findById(parentId)
                .orElseThrow(() -> new ResourceNotFoundException("Parent not found"));

        Student student = studentRepository.findById(request.getStudentId())
                .orElseThrow(() -> new ResourceNotFoundException("Student not found"));

        if (student.getParent() == null || !student.getParent().getId().equals(parentId)) {
            throw new TenantAccessException("You do not have access to this student");
        }

        School school = student.getSchool();
        if (school == null) {
            throw new RuntimeException("Student is not assigned to a school");
        }

        FeeType feeType = feeTypeRepository.findById(request.getFeeTypeId())
                .orElseThrow(() -> new ResourceNotFoundException("Fee type not found"));

        if (feeType.getSchool() == null || !feeType.getSchool().getId().equals(school.getId())) {
            throw new TenantAccessException("Access denied for this fee type");
        }

        if (Boolean.FALSE.equals(feeType.getIsActive())) {
            throw new RuntimeException("Fee type is not active");
        }

        com.schoolpay.model.StudentCharge charge = null;
        if (chargeService != null) {
            charge = chargeService.ensureCharge(
                    school.getId(), student.getId(), feeType.getId(), request.getMonth(), request.getYear());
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
                    charge, request.getAmount(), school.getId(), "TELEBIRR", com.schoolpay.fee.DueDateCalculator.getTodayInAddis());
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
                throw new RuntimeException("Fee already paid for this month");
            }
            paymentAmount = request.getAmount() != null ? request.getAmount() : outstanding;
            grossAmount = paymentAmount;
        } else {
            boolean alreadyPaid = paymentRepository.existsByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(
                    student.getId(), feeType.getId(), request.getMonth(), request.getYear(), "PAID"
            );
            if (alreadyPaid) {
                throw new RuntimeException("Fee already paid for this month");
            }
            paymentAmount = request.getAmount() != null ? request.getAmount() : feeType.getAmount();
            grossAmount = paymentAmount;
        }

        CheckoutConsent.requireMatch(request, paymentAmount, grossAmount);

        // 7. Check for existing PENDING payment: return existing without creating duplicate
        Optional<Payment> existingPending = paymentRepository.findFirstByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(
                student.getId(), feeType.getId(), request.getMonth(), request.getYear(), "PENDING"
        );
        if (existingPending.isPresent()) {
            Payment p = existingPending.get();
            BigDecimal effectiveGross = p.getGrossAmount() != null ? p.getGrossAmount() : p.getAmount();
            if (!"TELEBIRR".equalsIgnoreCase(p.getPaymentMethod())) {
                throw CheckoutConsent.pendingConflict();
            }
            CheckoutConsent.requireMatch(request, p.getAmount(), effectiveGross);
            String checkoutUrl = paymentConfig.isSandboxMode()
                    ? String.format("http://localhost:5173/parent/payment/sandbox?txRef=%s&amount=%s", p.getTxRef(), effectiveGross)
                    : (paymentConfig.getReturnUrl() + "?txRef=" + p.getTxRef());

            return PaymentInitResponse.builder()
                    .checkoutUrl(checkoutUrl)
                    .txRef(p.getTxRef())
                    .amount(p.getAmount())
                    .grossAmount(effectiveGross)
                    .earlyDiscountAmount(p.getEarlyDiscountAmount())
                    .platformFeeAmount(p.getPlatformFeeAmount())
                    .currency("ETB")
                    .studentName(student.getFullName())
                    .feeTypeName(feeType.getName())
                    .status("PENDING")
                    .sandboxMode(paymentConfig.isSandboxMode())
                    .paymentId(p.getId())
                    .build();
        }

        // 8. Generate txRef
        String txRef = txRefGenerator.generate(school.getId(), student.getId(), feeType.getId(), request.getMonth(), request.getYear());

        // 9. Create Payment record
        Payment payment = Payment.builder()
                .student(student)
                .feeType(feeType)
                .school(school)
                .charge(charge)
                .status("PENDING")
                .paymentMethod("TELEBIRR")
                .txRef(txRef)
                .amount(paymentAmount)
                .earlyDiscountAmount(earlyDiscountAmount)
                .platformFeeAmount(platformFeeAmount)
                .grossAmount(grossAmount)
                .feeModeSnapshot(feeModeSnapshot)
                .feePercentSnapshot(feePercentSnapshot)
                .feeFlatSnapshot(feeFlatSnapshot)
                .month(request.getMonth())
                .year(request.getYear())
                .paidAt(null)
                .build();

        // 10. Save payment
        payment = paymentRepository.save(payment);

        String checkoutUrl;
        boolean sandbox = paymentConfig.isSandboxMode();
        if (telebirrGatewayAdapter != null) {
            com.schoolpay.gateway.PaymentInitResult initResult = telebirrGatewayAdapter.initiate(
                    com.schoolpay.gateway.PaymentInitiationRequest.builder()
                            .txRef(payment.getTxRef())
                            .amount(payment.getGrossAmount())
                            .schoolId(school.getId())
                            .studentId(student.getId())
                            .studentName(student.getFullName())
                            .feeTypeId(feeType.getId())
                            .feeTypeName(feeType.getName())
                            .month(request.getMonth())
                            .year(request.getYear())
                            .paymentMethod("TELEBIRR")
                            .build()
            );
            checkoutUrl = initResult.getCheckoutUrl();
            sandbox = initResult.isSandboxMode();
        } else if (sandbox) {
            checkoutUrl = String.format("http://localhost:5173/parent/payment/sandbox?txRef=%s&amount=%s",
                    payment.getTxRef(), payment.getGrossAmount());
        } else {
            checkoutUrl = paymentConfig.getReturnUrl() + "?txRef=" + payment.getTxRef();
        }

        return PaymentInitResponse.builder()
                .checkoutUrl(checkoutUrl)
                .txRef(payment.getTxRef())
                .amount(payment.getAmount())
                .grossAmount(payment.getGrossAmount())
                .earlyDiscountAmount(payment.getEarlyDiscountAmount())
                .platformFeeAmount(payment.getPlatformFeeAmount())
                .currency("ETB")
                .studentName(student.getFullName())
                .feeTypeName(feeType.getName())
                .status("PENDING")
                .sandboxMode(sandbox)
                .paymentId(payment.getId())
                .build();
    }

    @Autowired(required = false)
    private PaymentProcessingService paymentProcessingService;

    @Autowired(required = false)
    private com.fasterxml.jackson.databind.ObjectMapper objectMapper;

    @Transactional
    public void handleWebhook(WebhookPayload payload) {
        handleWebhook(payload, java.util.Collections.emptyMap());
    }

    @Autowired(required = false)
    private PaymentStateMachine paymentStateMachine;

    @Transactional
    public void handleWebhook(WebhookPayload payload, java.util.Map<String, String> headers) {
        if (payload == null || payload.getTxRef() == null) {
            log.warn("Received empty webhook payload or null txRef");
            return;
        }

        if (paymentProcessingService != null && objectMapper != null) {
            try {
                String json = objectMapper.writeValueAsString(payload);
                paymentProcessingService.processWebhook("TELEBIRR", json, headers);
                return;
            } catch (Exception e) {
                log.error("Error delegating to PaymentProcessingService: {}", e.getMessage());
            }
        }

        // Fallback for isolated legacy calls
        Optional<Payment> paymentOpt = paymentRepository.findByTxRef(payload.getTxRef());
        if (paymentOpt.isEmpty()) {
            log.warn("Payment not found for webhook txRef: {}", payload.getTxRef());
            return;
        }

        Payment payment = paymentOpt.get();

        if (paymentStateMachine != null) {
            if ("SUCCESS".equalsIgnoreCase(payload.getStatus())) {
                paymentStateMachine.transition(payment, com.schoolpay.model.PaymentStatus.PAID,
                        com.schoolpay.model.PaymentTransitionSource.WEBHOOK, "Telebirr webhook confirmed payment");
                log.info("Payment {} confirmed as PAID via webhook", payload.getTxRef());
            } else if ("FAILED".equalsIgnoreCase(payload.getStatus())) {
                paymentStateMachine.transition(payment, com.schoolpay.model.PaymentStatus.FAILED,
                        com.schoolpay.model.PaymentTransitionSource.WEBHOOK, "Telebirr webhook reported failure");
                log.warn("Payment {} failed via webhook", payload.getTxRef());
            }
        } else {
            throw new IllegalStateException("PaymentStateMachine is required to process payment transitions");
        }
    }

    @Transactional
    public void handleWebhook(String rawPayload, java.util.Map<String, String> headers) {
        if (paymentProcessingService != null) {
            paymentProcessingService.processWebhook("TELEBIRR", rawPayload, headers);
        }
    }

    private String getMonthName(Integer month) {
        if (month == null || month < 1 || month > 12) {
            return "Month " + month;
        }
        return java.time.Month.of(month)
                .getDisplayName(java.time.format.TextStyle.FULL, java.util.Locale.ENGLISH);
    }

    @Transactional(readOnly = true)
    public PaymentResponse checkPaymentStatus(String txRef, Long parentId) {
        Payment payment = paymentRepository.findByTxRef(txRef)
                .orElseThrow(() -> new ResourceNotFoundException("Payment not found"));

        if (parentId != null) {
            if (payment.getStudent() == null || payment.getStudent().getParent() == null
                    || !payment.getStudent().getParent().getId().equals(parentId)) {
                throw new TenantAccessException("You do not have access to this payment");
            }
        }

        return PaymentResponse.builder()
                .id(payment.getId())
                .studentId(payment.getStudent() != null ? payment.getStudent().getId() : null)
                .studentName(payment.getStudent() != null ? payment.getStudent().getFullName() : null)
                .studentGrade(payment.getStudent() != null ? payment.getStudent().getGrade() : null)
                .feeTypeId(payment.getFeeType() != null ? payment.getFeeType().getId() : null)
                .feeTypeName(payment.getFeeType() != null ? payment.getFeeType().getName() : null)
                .schoolId(payment.getSchool() != null ? payment.getSchool().getId() : null)
                .schoolName(payment.getSchool() != null ? payment.getSchool().getName() : null)
                .parentName(payment.getStudent() != null && payment.getStudent().getParent() != null ? payment.getStudent().getParent().getName() : null)
                .amount(payment.getAmount())
                .grossAmount(payment.getGrossAmount() != null ? payment.getGrossAmount() : payment.getAmount())
                .earlyDiscountAmount(payment.getEarlyDiscountAmount())
                .platformFeeAmount(payment.getPlatformFeeAmount())
                .feeModeSnapshot(payment.getFeeModeSnapshot())
                .status(payment.getStatus())
                .paymentMethod(payment.getPaymentMethod())
                .txRef(payment.getTxRef())
                .paidAt(payment.getPaidAt())
                .month(payment.getMonth())
                .year(payment.getYear())
                .recordedByName(payment.getRecordedBy() != null ? payment.getRecordedBy().getName() : "Online / Telebirr")
                .createdAt(payment.getCreatedAt())
                .build();
    }
}
