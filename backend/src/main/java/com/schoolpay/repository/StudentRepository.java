package com.schoolpay.repository;

import com.schoolpay.model.Student;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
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
    @EntityGraph(attributePaths = {"school"})
    List<Student> findByParentIdAndIsActiveTrue(Long parentId);
    boolean existsBySchoolIdAndFullNameAndParentPhone(Long schoolId, String fullName, String parentPhone);
    Long countBySchoolId(Long schoolId);
    Long countBySchoolIdAndIsActiveTrue(Long schoolId);
    Long countByIsActiveTrue();

    // Paginated — replaces findBySchoolIdAndIsActiveTrue
    @EntityGraph(attributePaths = {"school"})
    Page<Student> findBySchoolIdAndIsActiveTrue(
        Long schoolId, Pageable pageable);

    // Paginated with search
    @EntityGraph(attributePaths = {"school"})
    @Query("SELECT s FROM Student s WHERE " +
           "s.school.id = :schoolId AND " +
           "s.isActive = true AND (" +
           "LOWER(s.fullName) LIKE LOWER(CONCAT('%', :search, '%')) OR " +
           "LOWER(s.grade) LIKE LOWER(CONCAT('%', :search, '%')) OR " +
           "LOWER(s.parentName) LIKE LOWER(CONCAT('%', :search, '%'))" +
           ")")
    Page<Student> searchActiveStudents(
        @Param("schoolId") Long schoolId,
        @Param("search") String search,
        Pageable pageable);

    // All students paginated (including inactive)
    Page<Student> findBySchoolId(
        Long schoolId, Pageable pageable);
}
