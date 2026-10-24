package com.schoolpay.repository;

import com.schoolpay.model.SchoolPaymentSettings;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface SchoolPaymentSettingsRepository extends JpaRepository<SchoolPaymentSettings, Long> {

    Optional<SchoolPaymentSettings> findBySchoolId(Long schoolId);

    Optional<SchoolPaymentSettings> findByIdAndSchoolId(Long id, Long schoolId);
}
