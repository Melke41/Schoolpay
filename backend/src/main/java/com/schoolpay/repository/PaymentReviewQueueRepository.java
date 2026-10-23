package com.schoolpay.repository;

import com.schoolpay.model.PaymentReviewQueue;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface PaymentReviewQueueRepository extends JpaRepository<PaymentReviewQueue, Long> {
    Page<PaymentReviewQueue> findByStatusOrderByCreatedAtDesc(String status, Pageable pageable);
    Page<PaymentReviewQueue> findAllByOrderByCreatedAtDesc(Pageable pageable);
    long countByStatus(String status);
    Optional<PaymentReviewQueue> findByTxRefAndStatus(String txRef, String status);
}
