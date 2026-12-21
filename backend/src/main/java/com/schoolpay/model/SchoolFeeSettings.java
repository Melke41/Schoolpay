package com.schoolpay.model;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "school_fee_settings",
       uniqueConstraints = {
           @UniqueConstraint(name = "uq_school_fee_settings_school", columnNames = {"school_id"})
       })
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SchoolFeeSettings {

    @Version
    private long policyVersion;

    @Column(nullable = false)
    private boolean payerChoiceAllowed;

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "school_id", nullable = false, unique = true)
    private School school;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "platform_fee_mode", nullable = false, length = 30)
    private PlatformFeeMode platformFeeMode = PlatformFeeMode.NONE;

    @Builder.Default
    @Column(name = "fee_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal feePercent = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "fee_flat_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal feeFlatAmount = BigDecimal.ZERO;

    @Column(name = "fee_min_amount", precision = 12, scale = 2)
    private BigDecimal feeMinAmount;

    @Column(name = "fee_max_amount", precision = 12, scale = 2)
    private BigDecimal feeMaxAmount;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "updated_by_admin_id")
    private Admin updatedByAdmin;

    @Builder.Default
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt = LocalDateTime.now();

    @PreUpdate
    @PrePersist
    public void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }
}
