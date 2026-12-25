package com.schoolpay.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "reconciliation_runs")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ReconciliationRun {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "started_at", nullable = false)
    private LocalDateTime startedAt;

    @Column(name = "finished_at")
    private LocalDateTime finishedAt;

    @Builder.Default
    @Column(name = "checked_count", nullable = false)
    private Integer checkedCount = 0;

    @Builder.Default
    @Column(name = "matched_count", nullable = false)
    private Integer matchedCount = 0;

    @Builder.Default
    @Column(name = "fixed_count", nullable = false)
    private Integer fixedCount = 0;

    @Builder.Default
    @Column(name = "flagged_count", nullable = false)
    private Integer flaggedCount = 0;

    @Builder.Default
    @Column(name = "status", nullable = false)
    private String status = "RUNNING"; // RUNNING | COMPLETED | FAILED

    @Column(name = "error_message", length = 500)
    private String errorMessage;

    @Column(name = "journal_mismatch_count")
    private Long journalMismatchCount;

    @PrePersist
    protected void onCreate() {
        if (startedAt == null) {
            startedAt = LocalDateTime.now();
        }
    }
}
