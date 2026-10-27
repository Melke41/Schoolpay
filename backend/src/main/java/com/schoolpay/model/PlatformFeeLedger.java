package com.schoolpay.model;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "platform_fee_ledger",
       uniqueConstraints = {
           @UniqueConstraint(name = "uq_platform_fee_ledger_payment", columnNames = {"payment_id"})
       },
       indexes = {
           @Index(name = "idx_platform_fee_ledger_school_created", columnList = "school_id, created_at DESC"),
           @Index(name = "idx_platform_fee_ledger_payment", columnList = "payment_id")
       })
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PlatformFeeLedger {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "school_id", nullable = false)
    private School school;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "payment_id", nullable = false, unique = true)
    private Payment payment;

    @Column(name = "fee_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal feeAmount;

    @Enumerated(EnumType.STRING)
    @Column(name = "mode", nullable = false, length = 30)
    private PlatformFeeMode mode;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private PlatformFeeStatus status = PlatformFeeStatus.ACCRUED;

    @Builder.Default
    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();

    @Column(name = "voided_at")
    private LocalDateTime voidedAt;
}
