package com.schoolpay.repository;

import com.schoolpay.model.ReconciliationRun;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ReconciliationRunRepository extends JpaRepository<ReconciliationRun, Long> {
    @Query(value = "SELECT count(*) FROM public.payment_journal_mismatches", nativeQuery = true)
    long countJournalMismatches();

    List<ReconciliationRun> findTop30ByOrderByStartedAtDesc();
    Optional<ReconciliationRun> findFirstByStatusOrderByStartedAtDesc(String status);
}
