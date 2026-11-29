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

    @Builder.Default
    @Column(name = "early_discount_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal earlyDiscountAmount = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "platform_fee_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal platformFeeAmount = BigDecimal.ZERO;

    @Column(name = "gross_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal grossAmount;

    @Column(name = "fee_mode_snapshot", length = 30)
    private String feeModeSnapshot;

    @Column(name = "fee_percent_snapshot", precision = 5, scale = 2)
    private BigDecimal feePercentSnapshot;

    @Column(name = "fee_flat_snapshot", precision = 12, scale = 2)
    private BigDecimal feeFlatSnapshot;

    @Column(name = "gateway_fee_amount", precision = 12, scale = 2)
    private BigDecimal gatewayFeeAmount;

    @Column(name = "gateway_reference", length = 120)
    private String gatewayReference;

    @Builder.Default
    @Column(name = "currency", nullable = false, length = 10)
    private String currency = "ETB";

    @PrePersist
    @PreUpdate
    protected void ensureFeeDefaults() {
        if (this.earlyDiscountAmount == null) {
            this.earlyDiscountAmount = BigDecimal.ZERO;
        }
        if (this.platformFeeAmount == null) {
            this.platformFeeAmount = BigDecimal.ZERO;
        }
        if (this.grossAmount == null && this.amount != null) {
            this.grossAmount = this.amount;
        }
        if (this.currency == null || this.currency.isBlank()) {
            this.currency = "ETB";
        }
    }
}
