package com.schoolpay.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.schoolpay.annotation.CrossTenantAccess;
import com.schoolpay.config.PaymentConfig;
import com.schoolpay.dto.InitiatePaymentRequest;
import com.schoolpay.dto.PaymentInitResponse;
import com.schoolpay.dto.PaymentQuoteResponse;
import com.schoolpay.dto.PaymentRailsResponse;
import com.schoolpay.dto.PaymentResponse;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.fee.DueDateCalculator;
import com.schoolpay.gateway.ChapaGatewayAdapter;
import com.schoolpay.gateway.GatewayStatusResult;
import com.schoolpay.gateway.PaymentInitResult;
import com.schoolpay.gateway.PaymentInitiationRequest;
import com.schoolpay.model.ChargeStatus;
import com.schoolpay.model.FeeType;
import com.schoolpay.model.Parent;
import com.schoolpay.model.Payment;
import com.schoolpay.model.PaymentReviewQueue;
import com.schoolpay.model.PaymentStatus;
import com.schoolpay.model.PaymentTransitionSource;
import com.schoolpay.model.School;
import com.schoolpay.model.Student;
import com.schoolpay.model.StudentCharge;
import com.schoolpay.repository.FeeTypeRepository;
import com.schoolpay.repository.ParentRepository;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.PaymentReviewQueueRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.util.TxRefGenerator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Slf4j
@CrossTenantAccess(reason = "Parent payment initiation, quote, and verification across schools; authorized via parent ownership check")
public class ChapaPaymentService {

    private static final String METHOD_CHAPA = "CHAPA";

    private final PaymentConfig paymentConfig;
    private final ChapaGatewayAdapter chapaGatewayAdapter;
    private final PaymentRepository paymentRepository;
    private final StudentRepository studentRepository;
    private final FeeTypeRepository feeTypeRepository;
    private final ParentRepository parentRepository;
    private final TxRefGenerator txRefGenerator;

    @Autowired(required = false)
    private ChargeService chargeService;

    @Autowired(required = false)
    private PaymentAmountResolver paymentAmountResolver;

    @Autowired(required = false)
    private PaymentProcessingService paymentProcessingService;

    @Autowired(required = false)
    private PaymentStateMachine paymentStateMachine;

    @Autowired(required = false)
    private PaymentReviewQueueRepository paymentReviewQueueRepository;

    @Autowired(required = false)
    private ObjectMapper objectMapper;

    private final Cache<String, String> checkoutUrlCache = Caffeine.newBuilder()
            .maximumSize(5_000)
            .expireAfterWrite(Duration.ofMinutes(30))
            .build();

    public PaymentRailsResponse getPaymentRails() {
        return PaymentRailsResponse.builder()
                .chapaEnabled(paymentConfig.isChapaEnabled())
                .telebirrEnabled(paymentConfig.isTelebirrEnabled())
                .cbeEnabled(paymentConfig.isCbeEnabled())
                .chapaSandboxMode(paymentConfig.isChapaSandboxMode())
                .chapaDefaultFeePercent(paymentConfig.getChapaDefaultFeePercent())
                .chapaDefaultFeeFlat(paymentConfig.getChapaDefaultFeeFlat())
                .build();
    }

    @Transactional
    public PaymentQuoteResponse quotePayment(
            Long studentId,
            Long feeTypeId,
            Integer month,
            Integer year,
            BigDecimal requestedAmount,
            String paymentMethod,
            Long parentId) {
        String effectiveMethod = (paymentMethod == null || paymentMethod.isBlank())
                ? METHOD_CHAPA
                : paymentMethod.trim().toUpperCase(Locale.ROOT);

        PaymentContext ctx = validateAndLoadContext(studentId, feeTypeId, parentId);
        ResolvedAmounts resolved = resolveAmounts(ctx, month, year, requestedAmount, effectiveMethod);

        return PaymentQuoteResponse.builder()
                .principalAmount(resolved.principalAmount())
                .earlyDiscountAmount(resolved.earlyDiscountAmount())
                .platformFeeAmount(resolved.platformFeeAmount())
                .grossAmount(resolved.grossAmount())
                .feeMode(resolved.feeModeSnapshot())
                .feePercent(resolved.feePercentSnapshot())
                .feeFlat(resolved.feeFlatSnapshot())
                .currency("ETB")
                .paymentMethod(effectiveMethod)
                .build();
    }

    @Transactional
    public PaymentInitResponse initiatePayment(InitiatePaymentRequest request, Long parentId) {
        if (!paymentConfig.isChapaEnabled()) {
            throw new IllegalStateException("Chapa payment rail is currently disabled.");
        }

        PaymentContext ctx = validateAndLoadContext(request.getStudentId(), request.getFeeTypeId(), parentId);
        ResolvedAmounts resolved = resolveAmounts(
                ctx, request.getMonth(), request.getYear(), request.getAmount(), METHOD_CHAPA);

        CheckoutConsent.requireMatch(request, resolved.principalAmount(), resolved.grossAmount());
        Optional<Payment> existingPending = paymentRepository.findFirstByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(
                ctx.student().getId(), ctx.feeType().getId(), request.getMonth(), request.getYear(), "PENDING");

        if (existingPending.isPresent()) {
            Payment pending = existingPending.get();
            boolean sameMethod = METHOD_CHAPA.equalsIgnoreCase(pending.getPaymentMethod());
            boolean sameAmount = pending.getAmount() != null
                    && pending.getAmount().compareTo(resolved.principalAmount()) == 0;

            if (sameMethod && sameAmount) {
                CheckoutConsent.requireMatch(request, pending.getAmount(),
                        pending.getGrossAmount() != null ? pending.getGrossAmount() : pending.getAmount());
                if (paymentConfig.isChapaSandboxMode()) {
                    BigDecimal effectiveGross = pending.getGrossAmount() != null
                            ? pending.getGrossAmount()
                            : pending.getAmount();
                    PaymentInitResult sandboxResult = chapaGatewayAdapter.initiate(PaymentInitiationRequest.builder()
                            .txRef(pending.getTxRef())
                            .amount(effectiveGross)
                            .feeTypeName(ctx.feeType().getName())
                            .paymentMethod(METHOD_CHAPA)
                            .build());
                    return buildInitResponse(pending, ctx.student(), ctx.feeType(), sandboxResult.getCheckoutUrl(), true);
                }

                String cachedCheckoutUrl = checkoutUrlCache.getIfPresent(pending.getTxRef());
                if (cachedCheckoutUrl != null && !cachedCheckoutUrl.isBlank()) {
                    return buildInitResponse(pending, ctx.student(), ctx.feeType(), cachedCheckoutUrl, false);
                }
            }

            // The previous checkout may still settle even when its cached URL is gone.
            throw CheckoutConsent.pendingConflict();
        }

        String txRef = txRefGenerator.generate(
                ctx.school().getId(),
                ctx.student().getId(),
                ctx.feeType().getId(),
                request.getMonth(),
                request.getYear());

        Payment payment = Payment.builder()
                .student(ctx.student())
                .feeType(ctx.feeType())
                .school(ctx.school())
                .charge(resolved.charge())
                .status("PENDING")
                .paymentMethod(METHOD_CHAPA)
                .txRef(txRef)
                .amount(resolved.principalAmount())
                .earlyDiscountAmount(resolved.earlyDiscountAmount())
                .platformFeeAmount(resolved.platformFeeAmount())
                .grossAmount(resolved.grossAmount())
                .feeModeSnapshot(resolved.feeModeSnapshot())
                .feePercentSnapshot(resolved.feePercentSnapshot())
                .feeFlatSnapshot(resolved.feeFlatSnapshot())
                .month(request.getMonth())
                .year(request.getYear())
                .paidAt(null)
                .build();

        payment = paymentRepository.save(payment);

        String[] parentNames = splitName(ctx.parent().getName());
        PaymentInitResult initResult = chapaGatewayAdapter.initiate(PaymentInitiationRequest.builder()
                .txRef(payment.getTxRef())
                .amount(payment.getGrossAmount())
                .schoolId(ctx.school().getId())
                .studentId(ctx.student().getId())
                .studentName(ctx.student().getFullName())
                .feeTypeId(ctx.feeType().getId())
                .feeTypeName(ctx.feeType().getName())
                .month(request.getMonth())
                .year(request.getYear())
                .returnUrl(paymentConfig.getChapaReturnUrl())
                .notifyUrl(paymentConfig.getChapaCallbackUrl())
                .paymentMethod(METHOD_CHAPA)
                .customerFirstName(parentNames[0])
                .customerLastName(parentNames[1])
                .customerPhone(ctx.parent().getPhone())
                .build());

        if (!initResult.isSandboxMode() && initResult.getCheckoutUrl() != null) {
            checkoutUrlCache.put(payment.getTxRef(), initResult.getCheckoutUrl());
        }

        return buildInitResponse(payment, ctx.student(), ctx.feeType(),
                initResult.getCheckoutUrl(), initResult.isSandboxMode());
    }

    // Non-transactional: PaymentProcessingService.processWebhook manages its own transaction and REQUIRES_NEW audit/event writes
    public void handleWebhook(String rawPayload, Map<String, String> headers) {
        if (paymentProcessingService != null) {
            paymentProcessingService.processWebhook(METHOD_CHAPA, rawPayload, headers);
        }
    }

    public void confirmSandbox(String txRef) {
        if (!paymentConfig.isChapaSandboxMode()) {
            throw new IllegalStateException("Chapa sandbox mode is disabled");
        }
        Payment payment = paymentRepository.findByTxRef(txRef)
                .orElseThrow(() -> new ResourceNotFoundException("Payment not found"));
        BigDecimal expectedGross = payment.getGrossAmount() != null
                ? payment.getGrossAmount()
                : payment.getAmount();

        Map<String, Object> mockWebhook = new LinkedHashMap<>();
        mockWebhook.put("event", "charge.success");
        mockWebhook.put("status", "success");
        mockWebhook.put("tx_ref", txRef);
        mockWebhook.put("amount", expectedGross.setScale(2, RoundingMode.HALF_UP).toPlainString());
        mockWebhook.put("currency", "ETB");
        mockWebhook.put("reference", "CHAPA-SANDBOX-" + System.currentTimeMillis());

        try {
            String json = objectMapper != null
                    ? objectMapper.writeValueAsString(mockWebhook)
                    : String.format(Locale.US,
                            "{\"event\":\"charge.success\",\"status\":\"success\",\"tx_ref\":\"%s\",\"amount\":\"%.2f\",\"currency\":\"ETB\"}",
                            txRef, expectedGross);
            if (paymentProcessingService != null) {
                paymentProcessingService.processWebhook(METHOD_CHAPA, json, Collections.emptyMap());
            }
        } catch (Exception e) {
            throw new IllegalStateException("Failed to process Chapa sandbox confirmation: " + e.getMessage(), e);
        }
    }

    @Transactional
    public PaymentResponse checkPaymentStatus(String txRef, Long parentId) {
        Payment payment = paymentRepository.findByTxRef(txRef)
                .orElseThrow(() -> new ResourceNotFoundException("Payment not found"));

        if (parentId != null) {
            if (payment.getStudent() == null || payment.getStudent().getParent() == null
                    || !payment.getStudent().getParent().getId().equals(parentId)) {
                throw new TenantAccessException("You do not have access to this payment");
            }
        }

        // In live Chapa mode, reconcile PENDING payment via GET /v1/transaction/verify/{tx_ref}
        if (!paymentConfig.isChapaSandboxMode()
                && METHOD_CHAPA.equalsIgnoreCase(payment.getPaymentMethod())
                && "PENDING".equalsIgnoreCase(payment.getStatus())
                && paymentStateMachine != null) {
            payment = verifyAndSyncLiveChapaPayment(payment);
        }

        String recordedBy = payment.getRecordedBy() != null
                ? payment.getRecordedBy().getName()
                : resolveDefaultOnlineLabel(payment.getPaymentMethod());

        return PaymentResponse.builder()
                .id(payment.getId())
                .studentId(payment.getStudent() != null ? payment.getStudent().getId() : null)
                .studentName(payment.getStudent() != null ? payment.getStudent().getFullName() : null)
                .studentGrade(payment.getStudent() != null ? payment.getStudent().getGrade() : null)
                .feeTypeId(payment.getFeeType() != null ? payment.getFeeType().getId() : null)
                .feeTypeName(payment.getFeeType() != null ? payment.getFeeType().getName() : null)
                .schoolId(payment.getSchool() != null ? payment.getSchool().getId() : null)
                .schoolName(payment.getSchool() != null ? payment.getSchool().getName() : null)
                .parentName(payment.getStudent() != null && payment.getStudent().getParent() != null
                        ? payment.getStudent().getParent().getName() : null)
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
                .recordedByName(recordedBy)
                .createdAt(payment.getCreatedAt())
                .build();
    }

    private Payment verifyAndSyncLiveChapaPayment(Payment payment) {
        GatewayStatusResult statusResult = chapaGatewayAdapter.queryStatus(payment.getTxRef());
        if (statusResult == null || !statusResult.isReachable()) {
            return payment;
        }

        if ("PAID".equalsIgnoreCase(statusResult.getStatus())) {
            BigDecimal expectedGross = payment.getGrossAmount() != null
                    ? payment.getGrossAmount()
                    : payment.getAmount();
            if (statusResult.getAmount() != null && expectedGross != null
                    && expectedGross.compareTo(statusResult.getAmount()) != 0) {
                log.warn("Chapa verify amount mismatch for txRef={}: expected gross {} but got {}",
                        payment.getTxRef(), expectedGross, statusResult.getAmount());
                if (paymentReviewQueueRepository != null) {
                    paymentReviewQueueRepository.save(PaymentReviewQueue.builder()
                            .payment(payment)
                            .txRef(payment.getTxRef())
                            .reason("AMOUNT_MISMATCH")
                            .details(String.format(Locale.US,
                                    "Chapa verify expected ETB %.2f but reported ETB %.2f",
                                    expectedGross, statusResult.getAmount()))
                            .status("OPEN")
                            .build());
                }
                return payment;
            }
            return paymentStateMachine.transition(payment, PaymentStatus.PAID,
                    PaymentTransitionSource.RECONCILIATION, "Confirmed via Chapa verify API");
        }

        if ("FAILED".equalsIgnoreCase(statusResult.getStatus())) {
            return paymentStateMachine.transition(payment, PaymentStatus.FAILED,
                    PaymentTransitionSource.RECONCILIATION, "Chapa verify API reported payment failure");
        }

        return payment;
    }

    private PaymentContext validateAndLoadContext(Long studentId, Long feeTypeId, Long parentId) {
        Parent parent = parentRepository.findById(parentId)
                .orElseThrow(() -> new ResourceNotFoundException("Parent not found"));

        Student student = studentRepository.findById(studentId)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found"));

        if (student.getParent() == null || !student.getParent().getId().equals(parentId)) {
            throw new TenantAccessException("You do not have access to this student");
        }

        School school = student.getSchool();
        if (school == null) {
            throw new IllegalStateException("Student is not assigned to a school");
        }

        FeeType feeType = feeTypeRepository.findById(feeTypeId)
                .orElseThrow(() -> new ResourceNotFoundException("Fee type not found"));

        if (feeType.getSchool() == null || !feeType.getSchool().getId().equals(school.getId())) {
            throw new TenantAccessException("Access denied for this fee type");
        }

        if (Boolean.FALSE.equals(feeType.getIsActive())) {
            throw new IllegalStateException("Fee type is not active");
        }

        return new PaymentContext(parent, student, school, feeType);
    }

    private ResolvedAmounts resolveAmounts(
            PaymentContext ctx,
            Integer month,
            Integer year,
            BigDecimal requestedAmount,
            String paymentMethod) {
        StudentCharge charge = null;
        if (chargeService != null) {
            charge = chargeService.ensureCharge(
                    ctx.school().getId(), ctx.student().getId(), ctx.feeType().getId(), month, year);
        }

        if (paymentAmountResolver != null && charge != null) {
            PaymentAmountResolver.PaymentAmountQuote quote = paymentAmountResolver.resolveQuote(
                    charge, requestedAmount, ctx.school().getId(), paymentMethod, DueDateCalculator.getTodayInAddis());
            return new ResolvedAmounts(
                    charge,
                    quote.getPrincipalAmount(),
                    quote.getEarlyDiscountAmount(),
                    quote.getPlatformFeeAmount(),
                    quote.getGrossAmount(),
                    quote.getFeeModeSnapshot(),
                    quote.getFeePercentSnapshot(),
                    quote.getFeeFlatSnapshot());
        }

        if (charge != null) {
            BigDecimal outstanding = charge.getAmountDue().subtract(charge.getAmountPaid());
            if (outstanding.compareTo(BigDecimal.ZERO) <= 0
                    || ChargeStatus.PAID.equals(charge.getStatus())
                    || ChargeStatus.WAIVED.equals(charge.getStatus())
                    || ChargeStatus.CANCELLED.equals(charge.getStatus())) {
                throw new IllegalStateException("Fee already paid for this month");
            }
            BigDecimal principal = requestedAmount != null ? requestedAmount : outstanding;
            return new ResolvedAmounts(charge, principal, BigDecimal.ZERO, BigDecimal.ZERO,
                    principal, "NONE", BigDecimal.ZERO, BigDecimal.ZERO);
        }

        boolean alreadyPaid = paymentRepository.existsByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(
                ctx.student().getId(), ctx.feeType().getId(), month, year, "PAID");
        if (alreadyPaid) {
            throw new IllegalStateException("Fee already paid for this month");
        }
        BigDecimal principal = requestedAmount != null ? requestedAmount : ctx.feeType().getAmount();
        return new ResolvedAmounts(null, principal, BigDecimal.ZERO, BigDecimal.ZERO,
                principal, "NONE", BigDecimal.ZERO, BigDecimal.ZERO);
    }

    private PaymentInitResponse buildInitResponse(
            Payment payment, Student student, FeeType feeType, String checkoutUrl, boolean sandboxMode) {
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
                .paymentMethod(payment.getPaymentMethod())
                .sandboxMode(sandboxMode)
                .paymentId(payment.getId())
                .build();
    }

    private static String resolveDefaultOnlineLabel(String paymentMethod) {
        if ("CHAPA".equalsIgnoreCase(paymentMethod)) {
            return "Online / Chapa";
        }
        if ("CBE".equalsIgnoreCase(paymentMethod) || "CBE_BIRR".equalsIgnoreCase(paymentMethod)) {
            return "Online / CBE Birr";
        }
        return "Online / Telebirr";
    }

    private static String[] splitName(String fullName) {
        if (fullName == null || fullName.isBlank()) {
            return new String[]{"Parent", "SchoolPay"};
        }
        String[] parts = fullName.trim().split("\\s+", 2);
        String first = parts[0];
        String last = parts.length > 1 && !parts[1].isBlank() ? parts[1] : "Parent";
        return new String[]{first, last};
    }

    private record PaymentContext(Parent parent, Student student, School school, FeeType feeType) {}

    private record ResolvedAmounts(
            StudentCharge charge,
            BigDecimal principalAmount,
            BigDecimal earlyDiscountAmount,
            BigDecimal platformFeeAmount,
            BigDecimal grossAmount,
            String feeModeSnapshot,
            BigDecimal feePercentSnapshot,
            BigDecimal feeFlatSnapshot) {}
}
