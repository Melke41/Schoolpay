package com.schoolpay.repository;

import com.schoolpay.model.AuditLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {

    List<AuditLog> findBySchoolIdOrderByLoggedAtDesc(Long schoolId);

    List<AuditLog> findTop50BySchoolIdOrderByLoggedAtDesc(Long schoolId);

    List<AuditLog> findByActorPhoneOrderByLoggedAtDesc(String phone);

    List<AuditLog> findByResourceTypeAndResourceId(String resourceType, Long resourceId);

    List<AuditLog> findTop100ByOrderByLoggedAtDesc();

    @Query("SELECT a FROM AuditLog a WHERE " +
           "a.schoolId = :schoolId AND " +
           "a.loggedAt BETWEEN :from AND :to " +
           "ORDER BY a.loggedAt DESC")
    List<AuditLog> findBySchoolAndDateRange(
        @Param("schoolId") Long schoolId,
        @Param("from") LocalDateTime from,
        @Param("to") LocalDateTime to);
}
