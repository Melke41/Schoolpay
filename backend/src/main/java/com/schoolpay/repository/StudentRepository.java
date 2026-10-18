package com.schoolpay.repository;

import com.schoolpay.model.Student;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface StudentRepository extends JpaRepository<Student, Long> {
    List<Student> findBySchoolId(Long schoolId);
    List<Student> findBySchoolIdAndIsActiveTrue(Long schoolId);
    Optional<Student> findByIdAndSchoolId(Long id, Long schoolId);
    List<Student> findByParentPhone(String parentPhone);
    List<Student> findByParentId(Long parentId);
    List<Student> findByParentIdAndIsActiveTrue(Long parentId);
    boolean existsBySchoolIdAndFullNameAndParentPhone(Long schoolId, String fullName, String parentPhone);
    Long countBySchoolIdAndIsActiveTrue(Long schoolId);
}
