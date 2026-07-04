package com.schoolpay.repository;

import com.schoolpay.model.Subscription;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface SubscriptionRepository extends JpaRepository<Subscription, Long> {
    List<Subscription> findBySchoolId(Long schoolId);
    Optional<Subscription> findBySchoolIdAndBillingMonthAndBillingYear(Long schoolId, Integer month, Integer year);
}
