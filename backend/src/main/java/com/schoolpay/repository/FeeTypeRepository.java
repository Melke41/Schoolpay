package com.schoolpay.repository;

import com.schoolpay.model.FeeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface FeeTypeRepository extends JpaRepository<FeeType, Long> {
    List<FeeType> findBySchoolId(Long schoolId);
    List<FeeType> findBySchoolIdAndIsActiveTrue(Long schoolId);
    List<FeeType> findBySchoolIdAndType(Long schoolId, String type);
    java.util.Optional<FeeType> findByIdAndSchoolId(Long id, Long schoolId);
}
