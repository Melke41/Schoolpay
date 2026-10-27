package com.schoolpay.repository;

import com.schoolpay.model.SchoolFeeSettings;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface SchoolFeeSettingsRepository extends JpaRepository<SchoolFeeSettings, Long> {

    Optional<SchoolFeeSettings> findBySchoolId(Long schoolId);

    Optional<SchoolFeeSettings> findByIdAndSchoolId(Long id, Long schoolId);

    boolean existsBySchoolId(Long schoolId);
}
