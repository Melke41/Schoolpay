package com.schoolpay.repository;

import com.schoolpay.model.ChargeStatus;
import com.schoolpay.model.StudentCharge;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

@Repository
public interface StudentChargeRepository extends JpaRepository<StudentCharge, Long> {

    List<StudentCharge> findBySchoolId(Long schoolId);

    List<StudentCharge> findBySchoolIdAndMonthAndYear(Long schoolId, Integer month, Integer year);

    List<StudentCharge> findBySchoolIdAndStudentId(Long schoolId, Long studentId);

    List<StudentCharge> findBySchoolIdAndStudentIdAndMonthAndYear(Long schoolId, Long studentId, Integer month, Integer year);

    Optional<StudentCharge> findBySchoolIdAndStudentIdAndFeeTypeIdAndMonthAndYear(
            Long schoolId, Long studentId, Long feeTypeId, Integer month, Integer year);

    Optional<StudentCharge> findByIdAndSchoolId(Long id, Long schoolId);

    List<StudentCharge> findByStudentId(Long studentId);

    List<StudentCharge> findByStudentIdAndMonthAndYear(Long studentId, Integer month, Integer year);

    Optional<StudentCharge> findByStudentIdAndFeeTypeIdAndMonthAndYear(
            Long studentId, Long feeTypeId, Integer month, Integer year);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM StudentCharge c WHERE c.id = :id")
    Optional<StudentCharge> findByIdWithLock(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM StudentCharge c WHERE c.id = :id AND c.school.id = :schoolId")
    Optional<StudentCharge> findByIdAndSchoolIdWithLock(@Param("id") Long id, @Param("schoolId") Long schoolId);

    @Query("SELECT COALESCE(SUM(c.amountPaid), 0) FROM StudentCharge c WHERE c.school.id = :schoolId AND c.status = :status")
    BigDecimal getTotalPaidAmountBySchoolIdAndStatus(@Param("schoolId") Long schoolId, @Param("status") ChargeStatus status);

    @Query("SELECT COALESCE(SUM(c.amountPaid), 0) FROM StudentCharge c WHERE c.school.id = :schoolId")
    BigDecimal getTotalPaidAmountBySchoolId(@Param("schoolId") Long schoolId);

    @Query("SELECT COALESCE(SUM(c.amountDue), 0) FROM StudentCharge c WHERE c.school.id = :schoolId AND c.month = :month AND c.year = :year")
    BigDecimal getTotalExpectedBySchoolIdAndMonthAndYear(@Param("schoolId") Long schoolId, @Param("month") Integer month, @Param("year") Integer year);

    @Query("SELECT COALESCE(SUM(c.amountPaid), 0) FROM StudentCharge c WHERE c.school.id = :schoolId AND c.month = :month AND c.year = :year")
    BigDecimal getTotalCollectedBySchoolIdAndMonthAndYear(@Param("schoolId") Long schoolId, @Param("month") Integer month, @Param("year") Integer year);

    @Query("SELECT COUNT(DISTINCT c.student.id) FROM StudentCharge c WHERE c.school.id = :schoolId AND c.month = :month AND c.year = :year AND c.status = 'PAID'")
    Long countDistinctStudentsPaid(@Param("schoolId") Long schoolId, @Param("month") Integer month, @Param("year") Integer year);

    @Query("SELECT c FROM StudentCharge c WHERE c.school.id = :schoolId AND c.month = :month AND c.year = :year " +
           "AND c.status IN (com.schoolpay.model.ChargeStatus.UNPAID, com.schoolpay.model.ChargeStatus.PARTIAL) " +
           "AND c.dueDate IS NULL")
    List<StudentCharge> findUnpaidChargesWithoutDueDate(@Param("schoolId") Long schoolId,
                                                       @Param("month") Integer month,
                                                       @Param("year") Integer year);

    @Query("SELECT c FROM StudentCharge c WHERE c.school.id = :schoolId " +
           "AND c.status IN (com.schoolpay.model.ChargeStatus.UNPAID, com.schoolpay.model.ChargeStatus.PARTIAL) " +
           "AND c.dueDate IS NOT NULL")
    List<StudentCharge> findPotentiallyOverdueCharges(@Param("schoolId") Long schoolId);

    @Query("SELECT c FROM StudentCharge c WHERE c.school.id = :schoolId " +
           "AND c.status IN (com.schoolpay.model.ChargeStatus.UNPAID, com.schoolpay.model.ChargeStatus.PARTIAL) " +
           "AND c.dueDate = :dueDate AND c.reminderSentAt IS NULL")
    List<StudentCharge> findChargesDueForReminder(@Param("schoolId") Long schoolId,
                                                 @Param("dueDate") java.time.LocalDate dueDate);
}
