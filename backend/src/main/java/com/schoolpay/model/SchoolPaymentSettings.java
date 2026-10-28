package com.schoolpay.model;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;

@Entity
@Table(name = "school_payment_settings",
       uniqueConstraints = {
           @UniqueConstraint(name = "uq_school_payment_settings_school", columnNames = {"school_id"})
       })
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SchoolPaymentSettings extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "school_id", nullable = false, unique = true)
    private School school;

    @Builder.Default
    @Column(name = "allow_partial_payments", nullable = false)
    private Boolean allowPartialPayments = false;

    @Column(name = "min_partial_amount", precision = 12, scale = 2)
    private BigDecimal minPartialAmount;

    @Builder.Default
    @Column(name = "sibling_discount_enabled", nullable = false)
    private Boolean siblingDiscountEnabled = false;

    @Builder.Default
    @Column(name = "sibling_2nd_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal sibling2ndPercent = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "sibling_3rd_plus_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal sibling3rdPlusPercent = BigDecimal.ZERO;

    @Column(name = "sibling_4th_plus_percent", precision = 5, scale = 2)
    private BigDecimal sibling4thPlusPercent;

    @Builder.Default
    @Column(name = "sibling_fee_categories", nullable = false)
    private String siblingFeeCategories = "TUITION";

    @Builder.Default
    @Column(name = "sibling_ordering", nullable = false)
    private String siblingOrdering = "OLDEST_FIRST";

    @Builder.Default
    @Column(name = "staff_child_default_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal staffChildDefaultPercent = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "allow_discount_stacking", nullable = false)
    private Boolean allowDiscountStacking = false;

    @Builder.Default
    @Column(name = "due_dates_enabled", nullable = false)
    private Boolean dueDatesEnabled = false;

    @Column(name = "due_date_day_of_month")
    private Integer dueDateDayOfMonth;

    public Integer getDueDayOfMonth() {
        return dueDateDayOfMonth;
    }

    public void setDueDayOfMonth(Integer dueDayOfMonth) {
        this.dueDateDayOfMonth = dueDayOfMonth;
    }

    public static class SchoolPaymentSettingsBuilder {
        public SchoolPaymentSettingsBuilder dueDayOfMonth(Integer dueDayOfMonth) {
            this.dueDateDayOfMonth = dueDayOfMonth;
            return this;
        }
    }

    @Builder.Default
    @Column(name = "grace_period_days", nullable = false)
    private Integer gracePeriodDays = 0;

    @Builder.Default
    @Column(name = "late_fee_enabled", nullable = false)
    private Boolean lateFeeEnabled = false;

    @Enumerated(EnumType.STRING)
    @Column(name = "late_fee_type", length = 20)
    private LateFeeType lateFeeType;

    @Column(name = "late_fee_flat_amount", precision = 12, scale = 2)
    private BigDecimal lateFeeFlatAmount;

    @Column(name = "late_fee_percent", precision = 5, scale = 2)
    private BigDecimal lateFeePercent;

    @Column(name = "late_fee_max_amount", precision = 12, scale = 2)
    private BigDecimal lateFeeMaxAmount;

    @Builder.Default
    @Column(name = "late_fee_categories", nullable = false)
    private String lateFeeCategories = "TUITION";

    @Builder.Default
    @Column(name = "early_discount_enabled", nullable = false)
    private Boolean earlyDiscountEnabled = false;

    @Column(name = "early_discount_percent", precision = 5, scale = 2)
    private BigDecimal earlyDiscountPercent;

    @Column(name = "early_discount_days_before_due")
    private Integer earlyDiscountDaysBeforeDue;

    @Builder.Default
    @Column(name = "reminder_days_before_due", nullable = false)
    private Integer reminderDaysBeforeDue = 0;
}
