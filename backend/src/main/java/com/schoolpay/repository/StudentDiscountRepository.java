package com.schoolpay.repository;

import com.schoolpay.model.StudentDiscount;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface StudentDiscountRepository extends JpaRepository<StudentDiscount, Long> {

    List<StudentDiscount> findBySchoolId(Long schoolId);

    List<StudentDiscount> findByStudentIdAndSchoolId(Long studentId, Long schoolId);

    List<StudentDiscount> findByStudentIdAndSchoolIdAndActiveTrue(Long studentId, Long schoolId);

    Optional<StudentDiscount> findByIdAndSchoolId(Long id, Long schoolId);

    List<StudentDiscount> findByStudentIdAndActiveTrue(Long studentId);
}
