package com.schoolpay.model;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "payments")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Payment extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "student_id", nullable = false)
    private Student student;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "fee_type_id", nullable = false)
    private FeeType feeType;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "school_id", nullable = false)
    private School school;

    @Column(nullable = false)
    private BigDecimal amount;

    @Column(nullable = false)
    private String status; // values: "PENDING", "PAID", "FAILED"

    @Column(name = "payment_method", nullable = false)
    private String paymentMethod; // values: "TELEBIRR", "CBE", "CASH"

    @Column(name = "tx_ref", unique = true)
    private String txRef; // null for CASH payments

    @Column(name = "paid_at")
    private LocalDateTime paidAt;

    @Column(name = "payment_month", nullable = false)
    private Integer month; // 1-12

    @Column(name = "payment_year", nullable = false)
    private Integer year;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "recorded_by")
    private Admin recordedBy; // set when payment method is CASH

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "charge_id")
    private StudentCharge charge;

    @Column(name = "applied_to_charge", nullable = false)
    @Builder.Default
    private Boolean appliedToCharge = false;
}
