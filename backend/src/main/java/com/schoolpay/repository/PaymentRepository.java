package com.schoolpay.repository;

import com.schoolpay.model.Payment;
import org.springframework.data.jpa.repository.JpaRepository;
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

    @org.springframework.data.jpa.repository.Query("SELECT COUNT(p) FROM Payment p WHERE (:schoolId IS NULL OR p.school.id = :schoolId) AND p.month = :month AND p.year = :year AND p.status = :status")
    Long countBySchoolIdAndMonthAndYearAndStatus(@org.springframework.data.repository.query.Param("schoolId") Long schoolId,
                                                @org.springframework.data.repository.query.Param("month") Integer month,
                                                @org.springframework.data.repository.query.Param("year") Integer year,
                                                @org.springframework.data.repository.query.Param("status") String status);
}
