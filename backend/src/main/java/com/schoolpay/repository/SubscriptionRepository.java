package com.schoolpay.repository;

import com.schoolpay.model.Subscription;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface SubscriptionRepository extends JpaRepository<Subscription, Long> {

    List<Subscription> findBySchoolId(Long schoolId);

    Optional<Subscription> findByIdAndSchoolId(Long id, Long schoolId);

    Optional<Subscription> findBySchoolIdAndBillingMonthAndBillingYear(
        Long schoolId, Integer month, Integer year);

    List<Subscription> findByStatus(String status);

    List<Subscription> findByStatusAndDueDateBefore(
        String status, LocalDate date);

    // All schools with their latest subscription
    @Query("SELECT s FROM Subscription s WHERE s.id IN " +
        "(SELECT MAX(s2.id) FROM Subscription s2 " +
        "GROUP BY s2.school.id)")
    List<Subscription> findLatestPerSchool();

    List<Subscription> findBySchoolIdOrderByBillingYearDescBillingMonthDesc(Long schoolId);

    List<Subscription> findAllByOrderByBillingYearDescBillingMonthDescCreatedAtDesc();

    Optional<Subscription> findBySubscriptionTxRef(String txRef);

    Optional<Subscription> findByNotesContaining(String txRef);

    List<Subscription> findByBillingYear(Integer year);
}
