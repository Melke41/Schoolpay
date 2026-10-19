package com.schoolpay.repository;

import com.schoolpay.model.Payment;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface PaymentRepository extends JpaRepository<Payment, Long> {
    List<Payment> findBySchoolId(Long schoolId);
    List<Payment> findByStudentId(Long studentId);
    List<Payment> findBySchoolIdAndMonthAndYear(Long schoolId, Integer month, Integer year);
    List<Payment> findByStudentIdAndMonthAndYear(Long studentId, Integer month, Integer year);
    Optional<Payment> findByTxRef(String txRef);
    boolean existsByStudentIdAndFeeTypeIdAndMonthAndYear(Long studentId, Long feeTypeId, Integer month, Integer year);
    boolean existsByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(Long studentId, Long feeTypeId, Integer month, Integer year, String status);
    List<Payment> findBySchoolIdAndYear(Long schoolId, Integer year);
    List<Payment> findByYear(Integer year);
    List<Payment> findByMonthAndYear(Integer month, Integer year);
    Optional<Payment> findFirstByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(Long studentId, Long feeTypeId, Integer month, Integer year, String status);

    @Query("SELECT COUNT(p) FROM Payment p WHERE (:schoolId IS NULL OR p.school.id = :schoolId) AND p.month = :month AND p.year = :year AND p.status = :status")
    Long countBySchoolIdAndMonthAndYearAndStatus(@Param("schoolId") Long schoolId,
                                                @Param("month") Integer month,
                                                @Param("year") Integer year,
                                                @Param("status") String status);

    // Paginated by school
    Page<Payment> findBySchoolIdOrderByPaidAtDesc(
        Long schoolId, Pageable pageable);

    // Paginated by school + month + year
    Page<Payment> findBySchoolIdAndMonthAndYearOrderByPaidAtDesc(
        Long schoolId, Integer month, Integer year,
        Pageable pageable);

    // Paginated by student
    Page<Payment> findByStudentIdOrderByPaidAtDesc(
        Long studentId, Pageable pageable);

    // Parent payment history — paginated
    @Query("SELECT p FROM Payment p WHERE " +
           "p.student.id IN :studentIds AND " +
           "p.status = 'PAID' " +
           "ORDER BY p.paidAt DESC")
    Page<Payment> findParentPaymentHistory(
        @Param("studentIds") List<Long> studentIds,
        Pageable pageable);
}
