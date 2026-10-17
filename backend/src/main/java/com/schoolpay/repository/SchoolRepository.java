package com.schoolpay.repository;

import com.schoolpay.model.School;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface SchoolRepository extends JpaRepository<School, Long> {
    Optional<School> findByPhone(String phone);
    boolean existsByPhone(String phone);
    List<School> findBySubscriptionEndDate(LocalDate date);
    List<School> findBySubscriptionStatusIn(List<String> statuses);
}
