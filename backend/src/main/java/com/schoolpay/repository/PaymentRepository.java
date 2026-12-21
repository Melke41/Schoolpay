package com.schoolpay.repository;

import com.schoolpay.model.Payment;
import com.schoolpay.model.Student;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

@Repository
public interface PaymentRepository extends JpaRepository<Payment, Long> {
    @Query("""
            select new com.schoolpay.dto.DailyCollection(
                p.paymentMethod, count(p), sum(p.amount),
                sum(coalesce(p.platformFeeAmount, 0)), sum(coalesce(p.grossAmount, p.amount)))
            from Payment p
            where p.school.id = :schoolId and p.status = 'PAID'
              and p.paidAt >= :start and p.paidAt < :end
            group by p.paymentMethod order by p.paymentMethod
            """)
    List<com.schoolpay.dto.DailyCollection> dailyCollections(
            @Param("schoolId") Long schoolId, @Param("start") java.time.LocalDateTime start,
            @Param("end") java.time.LocalDateTime end);

    List<Payment> findBySchoolId(Long schoolId);
    List<Payment> findByStudentId(Long studentId);
    List<Payment> findByStudentIdAndSchoolId(Long studentId, Long schoolId);
    Optional<Payment> findByIdAndSchoolId(Long id, Long schoolId);
    List<Payment> findByStudentIdAndMonthAndYear(Long studentId, Integer month, Integer year);
    List<Payment> findByStudentIdAndSchoolIdAndMonthAndYear(Long studentId, Long schoolId, Integer month, Integer year);
    List<Payment> findBySchoolIdAndMonthAndYear(Long schoolId, Integer month, Integer year);
    Optional<Payment> findByTxRef(String txRef);

    @Query("SELECT p FROM Payment p LEFT JOIN FETCH p.student s LEFT JOIN FETCH p.feeType ft LEFT JOIN FETCH p.school sc LEFT JOIN FETCH p.charge c WHERE p.txRef = :txRef")
    Optional<Payment> findByTxRefWithDetails(@Param("txRef") String txRef);

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Payment p LEFT JOIN FETCH p.student s LEFT JOIN FETCH p.feeType ft LEFT JOIN FETCH p.school sc LEFT JOIN FETCH p.charge c WHERE p.id = :id")
    Optional<Payment> findByIdWithLock(@Param("id") Long id);
    boolean existsByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(Long studentId, Long feeTypeId, Integer month, Integer year, String status);
    List<Payment> findBySchoolIdAndYear(Long schoolId, Integer year);
    List<Payment> findByYear(Integer year);
    List<Payment> findByMonthAndYear(Integer month, Integer year);
    Optional<Payment> findFirstByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(Long studentId, Long feeTypeId, Integer month, Integer year, String status);
    boolean existsByChargeIdAndStatus(Long chargeId, String status);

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

    // Filter before pagination, keeping the parent's linked students as the outer scope.
    @Query("""
            SELECT p FROM Payment p
            WHERE p.student.id IN :studentIds
              AND (:studentId IS NULL OR p.student.id = :studentId)
              AND (:month IS NULL OR p.month = :month)
              AND (:year IS NULL OR p.year = :year)
              AND (p.status = 'PAID' OR (:includePending = true AND p.status = 'PENDING'))
            ORDER BY coalesce(p.paidAt, p.createdAt) DESC, p.id DESC
            """)
    Page<Payment> findParentPaymentHistory(
        @Param("studentIds") List<Long> studentIds,
        @Param("studentId") Long studentId,
        @Param("month") Integer month,
        @Param("year") Integer year,
        @Param("includePending") boolean includePending,
        Pageable pageable);

    // Get ALL payments for a school in a year - ONE query instead of N
    @Query("SELECT p FROM Payment p " +
           "WHERE p.school.id = :schoolId " +
           "AND p.year = :year " +
           "AND p.status = 'PAID'")
    List<Payment> findAllPaidBySchoolAndYear(
        @Param("schoolId") Long schoolId,
        @Param("year") Integer year);

    // Monthly totals — ONE aggregation query
    @Query("SELECT p.month, " +
           "COUNT(p), " +
           "COALESCE(SUM(p.amount), 0), " +
           "COUNT(DISTINCT p.student.id) " +
           "FROM Payment p " +
           "WHERE p.school.id = :schoolId " +
           "AND p.year = :year " +
           "AND p.status = 'PAID' " +
           "GROUP BY p.month " +
           "ORDER BY p.month")
    List<Object[]> getMonthlyTotals(
        @Param("schoolId") Long schoolId,
        @Param("year") Integer year);

    // Fee type breakdown — ONE aggregation query
    @Query("SELECT p.feeType.id, " +
           "p.feeType.name, " +
           "p.feeType.type, " +
           "COUNT(p), " +
           "COALESCE(SUM(p.amount), 0) " +
           "FROM Payment p " +
           "WHERE p.school.id = :schoolId " +
           "AND p.year = :year " +
           "AND p.status = 'PAID' " +
           "GROUP BY p.feeType.id, " +
           "p.feeType.name, p.feeType.type")
    List<Object[]> getFeeTypeBreakdown(
        @Param("schoolId") Long schoolId,
        @Param("year") Integer year);

    // Payment method breakdown — ONE query
    @Query("SELECT p.paymentMethod, " +
           "COUNT(p), " +
           "COALESCE(SUM(p.amount), 0) " +
           "FROM Payment p " +
           "WHERE p.school.id = :schoolId " +
           "AND p.year = :year " +
           "AND p.status = 'PAID' " +
           "GROUP BY p.paymentMethod")
    List<Object[]> getMethodBreakdown(
        @Param("schoolId") Long schoolId,
        @Param("year") Integer year);

    // Students paid this month — ONE query
    @Query("SELECT COUNT(DISTINCT p.student.id) " +
           "FROM Payment p " +
           "WHERE p.school.id = :schoolId " +
           "AND p.month = :month " +
           "AND p.year = :year " +
           "AND p.status = 'PAID'")
    Long countDistinctStudentsPaid(
        @Param("schoolId") Long schoolId,
        @Param("month") Integer month,
        @Param("year") Integer year);

    // Outstanding students — ONE query
    @Query("SELECT DISTINCT s FROM Student s " +
           "JOIN s.school sc " +
           "WHERE sc.id = :schoolId " +
           "AND s.isActive = true " +
           "AND NOT EXISTS (" +
           "  SELECT p FROM Payment p " +
           "  WHERE p.student.id = s.id " +
           "  AND p.month = :month " +
           "  AND p.year = :year " +
           "  AND p.status = 'PAID'" +
           ")")
    List<Student> findStudentsWithUnpaidFees(
        @Param("schoolId") Long schoolId,
        @Param("month") Integer month,
        @Param("year") Integer year,
        Pageable pageable);

    // Peak payment days — ONE aggregation
    @Query("SELECT DAY(p.paidAt), " +
           "COUNT(p), " +
           "COALESCE(SUM(p.amount), 0) " +
           "FROM Payment p " +
           "WHERE p.school.id = :schoolId " +
           "AND p.year = :year " +
           "AND p.status = 'PAID' " +
           "AND p.paidAt IS NOT NULL " +
           "GROUP BY DAY(p.paidAt) " +
           "ORDER BY COUNT(p) DESC")
    List<Object[]> getPeakPaymentDays(
        @Param("schoolId") Long schoolId,
        @Param("year") Integer year);

    // Total collected this month
    @Query("SELECT COALESCE(SUM(p.amount), 0) " +
           "FROM Payment p " +
           "WHERE p.school.id = :schoolId " +
           "AND p.month = :month " +
           "AND p.year = :year " +
           "AND p.status = 'PAID'")
    BigDecimal getTotalCollectedByMonth(
        @Param("schoolId") Long schoolId,
        @Param("month") Integer month,
        @Param("year") Integer year);

    // Monthly summary aggregation (count and total amount)
    @Query("SELECT COUNT(p), COALESCE(SUM(p.amount), 0) " +
           "FROM Payment p " +
           "WHERE p.school.id = :schoolId " +
           "AND p.month = :month " +
           "AND p.year = :year " +
           "AND p.status = 'PAID'")
    List<Object[]> getMonthlySummaryAggregated(
        @Param("schoolId") Long schoolId,
        @Param("month") Integer month,
        @Param("year") Integer year);

    // System-wide monthly totals for super admin
    @Query("SELECT p.month, " +
           "COUNT(p), " +
           "COALESCE(SUM(p.amount), 0) " +
           "FROM Payment p " +
           "WHERE p.year = :year " +
           "AND p.status = 'PAID' " +
           "GROUP BY p.month " +
           "ORDER BY p.month")
    List<Object[]> getSystemMonthlyTotals(
        @Param("year") Integer year);

    // Targeted parent summary queries (avoids loading all historical payments)
    @Query("SELECT p FROM Payment p LEFT JOIN FETCH p.feeType " +
           "WHERE p.student.id = :studentId AND p.month = :month AND p.year = :year AND p.status = :status")
    List<Payment> findByStudentIdAndMonthAndYearAndStatus(
        @Param("studentId") Long studentId,
        @Param("month") Integer month,
        @Param("year") Integer year,
        @Param("status") String status);

    @Query("SELECT COALESCE(SUM(p.amount), 0) FROM Payment p " +
           "WHERE p.student.id IN :studentIds AND p.status = 'PAID'")
    BigDecimal sumPaidAmountByStudentIds(@Param("studentIds") List<Long> studentIds);

    @Query("SELECT COUNT(p) FROM Payment p " +
           "WHERE p.student.id IN :studentIds AND p.status = 'PAID'")
    long countPaidByStudentIds(@Param("studentIds") List<Long> studentIds);

    // Dashboard recent 5 paid payments with details (avoids loading full history + N+1)
    @Query("SELECT p FROM Payment p LEFT JOIN FETCH p.student LEFT JOIN FETCH p.feeType " +
           "WHERE p.school.id = :schoolId AND p.status = 'PAID' " +
           "ORDER BY p.paidAt DESC")
    List<Payment> findRecentPaidBySchoolIdWithDetails(
        @Param("schoolId") Long schoolId,
        Pageable pageable);

    // Dashboard fee category totals for a specific month/year
    @Query("SELECT UPPER(ft.type), COALESCE(SUM(p.amount), 0) " +
           "FROM Payment p JOIN p.feeType ft " +
           "WHERE p.school.id = :schoolId AND p.month = :month AND p.year = :year AND p.status = 'PAID' " +
           "GROUP BY UPPER(ft.type)")
    List<Object[]> getTotalCollectedByFeeCategory(
        @Param("schoolId") Long schoolId,
        @Param("month") Integer month,
        @Param("year") Integer year);

    // Targeted PENDING queries for expiry & reconciliation crons (uses idx_payments_status, avoids findAll OOM)
    @Query("SELECT p FROM Payment p WHERE p.status = 'PENDING' AND p.createdAt < :cutoff AND UPPER(p.paymentMethod) <> 'CASH'")
    List<Payment> findStalePendingNonCash(@Param("cutoff") java.time.LocalDateTime cutoff);

    @Query("SELECT p FROM Payment p WHERE p.status = 'PENDING' AND UPPER(p.paymentMethod) = UPPER(:paymentMethod) AND p.txRef IS NOT NULL AND p.txRef <> '' AND p.createdAt < :cutoff")
    List<Payment> findStalePendingByMethod(@Param("paymentMethod") String paymentMethod, @Param("cutoff") java.time.LocalDateTime cutoff);

    @Query("SELECT p FROM Payment p WHERE p.createdAt > :after AND p.status IN ('PENDING', 'PAID') AND UPPER(p.paymentMethod) <> 'CASH' AND p.txRef IS NOT NULL AND p.txRef <> ''")
    List<Payment> findReconciliationCandidates(@Param("after") java.time.LocalDateTime after);
}
