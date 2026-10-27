package com.schoolpay.repository;

import com.schoolpay.model.ChargeAdjustment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ChargeAdjustmentRepository extends JpaRepository<ChargeAdjustment, Long> {

    List<ChargeAdjustment> findBySchoolId(Long schoolId);

    List<ChargeAdjustment> findByChargeIdAndSchoolId(Long chargeId, Long schoolId);

    List<ChargeAdjustment> findByChargeIdAndSchoolIdOrderByCreatedAtAsc(Long chargeId, Long schoolId);

    Optional<ChargeAdjustment> findByIdAndSchoolId(Long id, Long schoolId);

    List<ChargeAdjustment> findByChargeId(Long chargeId);
 
    boolean existsByChargeIdAndTypeIn(Long chargeId, java.util.Collection<com.schoolpay.model.AdjustmentType> types);

    List<ChargeAdjustment> findByChargeIdAndType(Long chargeId, com.schoolpay.model.AdjustmentType type);
}
