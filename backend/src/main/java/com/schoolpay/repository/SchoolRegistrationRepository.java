package com.schoolpay.repository;

import com.schoolpay.model.SchoolRegistration;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface SchoolRegistrationRepository extends JpaRepository<SchoolRegistration, Long> {
    List<SchoolRegistration> findByStatusOrderByCreatedAtDesc(String status);
    List<SchoolRegistration> findAllByOrderByCreatedAtDesc();
    boolean existsBySchoolPhone(String phone);
    boolean existsByContactPhone(String phone);
    Optional<SchoolRegistration> findByContactPhone(String phone);
    long countByStatus(String status);
}
