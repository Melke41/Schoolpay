package com.schoolpay.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "reminder_logs")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReminderLog extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "school_id")
    private School school;

    @Column(name = "reminder_month")
    private Integer month;

    @Column(name = "reminder_year")
    private Integer year;

    @Column(name = "total_reminded")
    private Integer totalReminded;

    @Column(name = "total_skipped")
    private Integer totalSkipped;

    @Column(name = "sent_by_phone")
    private String sentByPhone;

    @Column(name = "sent_at")
    private LocalDateTime sentAt;
}
