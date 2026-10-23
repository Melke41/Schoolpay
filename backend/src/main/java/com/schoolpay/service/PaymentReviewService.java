package com.schoolpay.service;

import com.schoolpay.dto.PagedResponse;
import com.schoolpay.dto.PaymentReviewDto;
import com.schoolpay.dto.ResolvePaymentReviewRequest;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.Admin;
import com.schoolpay.model.Payment;
import com.schoolpay.model.PaymentReviewQueue;
import com.schoolpay.model.PaymentStatus;
import com.schoolpay.model.PaymentTransitionSource;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.repository.PaymentRepository;
import com.schoolpay.repository.PaymentReviewQueueRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
@Slf4j
public class PaymentReviewService {

    private final PaymentReviewQueueRepository paymentReviewQueueRepository;
    private final PaymentRepository paymentRepository;
    private final PaymentStateMachine paymentStateMachine;
    private final AdminRepository adminRepository;

    @Autowired(required = false)
    private AuditLogService auditLogService;

    @Transactional(readOnly = true)
    public PagedResponse<PaymentReviewDto> getPagedReviews(String status, int page, int size) {
        Pageable pageable = PageRequest.of(page, size);
        Page<PaymentReviewQueue> queuePage;

        if (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status.trim())) {
            queuePage = paymentReviewQueueRepository.findByStatusOrderByCreatedAtDesc(status.trim().toUpperCase(), pageable);
        } else {
            queuePage = paymentReviewQueueRepository.findAllByOrderByCreatedAtDesc(pageable);
        }

        return PagedResponse.from(queuePage.map(this::toDto));
    }

    @Transactional(readOnly = true)
    public long getPendingCount() {
        return paymentReviewQueueRepository.countByStatus("OPEN");
    }

    @Transactional
    public PaymentReviewDto resolveReview(Long reviewId, ResolvePaymentReviewRequest request, Long adminId) {
        PaymentReviewQueue review = paymentReviewQueueRepository.findById(reviewId)
                .orElseThrow(() -> new ResourceNotFoundException("Payment review item not found with ID: " + reviewId));

        if ("RESOLVED".equalsIgnoreCase(review.getStatus())) {
            throw new IllegalStateException("Payment review item is already resolved");
        }

        Admin admin = adminId != null ? adminRepository.findById(adminId).orElse(null) : null;
        String resolvedBy = admin != null ? admin.getPhone() : "SUPER_ADMIN";

        String action = request.getAction() != null ? request.getAction().trim().toUpperCase() : "REJECT_PAYMENT";
        Payment payment = review.getPayment();

        if ("ACCEPT_PAYMENT".equals(action)) {
            if (payment != null) {
                // If the payment is EXPIRED or PENDING, transition it to PAID
                PaymentStatus currentStatus = paymentStateMachine.parseStatus(payment.getStatus());
                if (currentStatus == PaymentStatus.EXPIRED) {
                    // For an expired late payment manually approved by admin:
                    // Set status to PENDING first or directly transition to PAID
                    payment.setStatus("PENDING");
                    paymentStateMachine.transition(payment, PaymentStatus.PAID, PaymentTransitionSource.ADMIN,
                            "Manual review approved by " + resolvedBy + ": " + request.getResolutionNote());
                } else if (currentStatus == PaymentStatus.PENDING) {
                    paymentStateMachine.transition(payment, PaymentStatus.PAID, PaymentTransitionSource.ADMIN,
                            "Manual review approved by " + resolvedBy + ": " + request.getResolutionNote());
                }
            }
            log.info("Payment review {} accepted by {}", reviewId, resolvedBy);
        } else {
            if (payment != null && "PENDING".equalsIgnoreCase(payment.getStatus())) {
                paymentStateMachine.transition(payment, PaymentStatus.FAILED, PaymentTransitionSource.ADMIN,
                        "Manual review rejected by " + resolvedBy + ": " + request.getResolutionNote());
            }
            log.info("Payment review {} rejected by {}", reviewId, resolvedBy);
        }

        review.setStatus("RESOLVED");
        review.setResolvedBy(resolvedBy);
        review.setResolvedAt(LocalDateTime.now());
        review.setResolutionNote(request.getResolutionNote());
        PaymentReviewQueue saved = paymentReviewQueueRepository.save(review);

        if (auditLogService != null) {
            auditLogService.logAdminAction(
                    resolvedBy,
                    "SUPER_ADMIN",
                    adminId,
                    payment != null && payment.getSchool() != null ? payment.getSchool().getId() : null,
                    "PAYMENT_REVIEW_RESOLVED",
                    "PAYMENT_REVIEW",
                    review.getId(),
                    "OPEN",
                    String.format("Action: %s | Note: %s", action, request.getResolutionNote()),
                    "system"
            );
        }

        return toDto(saved);
    }

    private PaymentReviewDto toDto(PaymentReviewQueue item) {
        Payment p = item.getPayment();
        return PaymentReviewDto.builder()
                .id(item.getId())
                .paymentId(p != null ? p.getId() : null)
                .txRef(item.getTxRef() != null ? item.getTxRef() : (p != null ? p.getTxRef() : null))
                .studentName(p != null && p.getStudent() != null ? p.getStudent().getFullName() : null)
                .schoolName(p != null && p.getSchool() != null ? p.getSchool().getName() : null)
                .amount(p != null ? p.getAmount() : null)
                .reason(item.getReason())
                .details(item.getDetails())
                .status(item.getStatus())
                .resolvedBy(item.getResolvedBy())
                .resolvedAt(item.getResolvedAt())
                .resolutionNote(item.getResolutionNote())
                .createdAt(item.getCreatedAt())
                .build();
    }
}
