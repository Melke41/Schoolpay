package com.schoolpay.repository;

import com.schoolpay.model.PlatformFeeLedger;
import com.schoolpay.model.PlatformFeeStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

@Repository
public interface PlatformFeeLedgerRepository extends JpaRepository<PlatformFeeLedger, Long> {

    Optional<PlatformFeeLedger> findByPaymentId(Long paymentId);

    Optional<PlatformFeeLedger> findByPaymentIdAndSchoolId(Long paymentId, Long schoolId);

    boolean existsByPaymentId(Long paymentId);

    @org.springframework.data.jpa.repository.Modifying
    @Query(value = "INSERT INTO platform_fee_ledger (school_id, payment_id, fee_amount, mode, status, created_at) " +
                   "VALUES (:schoolId, :paymentId, :feeAmount, :mode, 'ACCRUED', CURRENT_TIMESTAMP) " +
                   "ON CONFLICT (payment_id) DO NOTHING", nativeQuery = true)
    int insertAccruedOnConflictDoNothing(@Param("schoolId") Long schoolId,
                                         @Param("paymentId") Long paymentId,
                                         @Param("feeAmount") BigDecimal feeAmount,
                                         @Param("mode") String mode);

    List<PlatformFeeLedger> findBySchoolIdOrderByCreatedAtDesc(Long schoolId);

    List<PlatformFeeLedger> findBySchoolIdAndStatusOrderByCreatedAtDesc(Long schoolId, PlatformFeeStatus status);

    @Query("SELECT l FROM PlatformFeeLedger l WHERE l.school.id = :schoolId " +
           "AND YEAR(l.createdAt) = :year AND MONTH(l.createdAt) = :month " +
           "ORDER BY l.createdAt DESC")
    List<PlatformFeeLedger> findBySchoolIdAndMonthAndYear(@Param("schoolId") Long schoolId,
                                                          @Param("year") int year,
                                                          @Param("month") int month);

    @Query("SELECT l.school.id AS schoolId, l.school.name AS schoolName, l.mode AS mode, " +
           "SUM(l.feeAmount) AS totalFee, COUNT(l) AS transactionCount " +
           "FROM PlatformFeeLedger l " +
           "WHERE l.status = :status AND YEAR(l.createdAt) = :year AND MONTH(l.createdAt) = :month " +
           "GROUP BY l.school.id, l.school.name, l.mode")
    List<PlatformFeeSummaryProjection> findMonthlySummary(@Param("status") PlatformFeeStatus status,
                                                          @Param("year") int year,
                                                          @Param("month") int month);

    @Query("SELECT COALESCE(SUM(l.feeAmount), 0) FROM PlatformFeeLedger l WHERE l.status = :status")
    BigDecimal getTotalFeeRevenueByStatus(@Param("status") PlatformFeeStatus status);

    interface PlatformFeeSummaryProjection {
        Long getSchoolId();
        String getSchoolName();
        com.schoolpay.model.PlatformFeeMode getMode();
        BigDecimal getTotalFee();
        Long getTransactionCount();
    }
}
