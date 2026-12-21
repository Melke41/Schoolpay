package com.schoolpay.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;

@Entity
@Table(name = "schools")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class School extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    @Column(name = "logo_url")
    private String logoUrl;

    private String address;
    private String phone;

    @Column(name = "city")
    private String city;

    @Column(name = "region")
    private String region;

    @Column(name = "subscription_status")
    private String subscriptionStatus; // values: "ACTIVE", "INACTIVE", "TRIAL"

    @Column(name = "subscription_end_date")
    private LocalDate subscriptionEndDate;

    @Column(name = "trial_through")
    private LocalDate trialThrough;

    @Column(name = "fixed_monthly_rate", precision = 14, scale = 2)
    private java.math.BigDecimal fixedMonthlyRate;

    @Column(name = "tagline")
    private String tagline;

    @Column(name = "primary_color")
    @Builder.Default
    private String primaryColor = "#1A56DB";

    @Column(name = "calendar_type", nullable = false)
    @Enumerated(EnumType.STRING)
    @Builder.Default
    private CalendarType calendarType = CalendarType.ETHIOPIAN;

    @Column(name = "settlement_method")
    @Builder.Default
    private String settlementMethod = "VIA_SCHOOLPAY";

    @Column(name = "merchant_account_ref")
    private String merchantAccountRef;
}
