package com.schoolpay.model;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "subscriptions")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Subscription extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "school_id", nullable = false)
    private School school;

    @Column(nullable = false)
    private BigDecimal amount;

    @Column(nullable = false)
    private String status; // values: "PAID", "UNPAID", "OVERDUE"

    @Column(name = "billing_month", nullable = false)
    private Integer billingMonth; // 1-12

    @Column(name = "billing_year", nullable = false)
    private Integer billingYear;

    @Column(name = "paid_at")
    private LocalDateTime paidAt;
}
