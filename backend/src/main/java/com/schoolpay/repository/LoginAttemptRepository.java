package com.schoolpay.repository;

import com.schoolpay.model.LoginAttempt;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface LoginAttemptRepository extends JpaRepository<LoginAttempt, Long> {

    // Count failed attempts in last N minutes
    @Query("SELECT COUNT(l) FROM LoginAttempt l " +
           "WHERE l.identifier = :identifier " +
           "AND l.success = false " +
           "AND l.attemptedAt > :since")
    Long countFailedAttempts(
        @Param("identifier") String identifier,
        @Param("since") LocalDateTime since);

    // Delete old attempts
    @Transactional
    @Modifying
    void deleteByAttemptedAtBefore(LocalDateTime cutoff);

    // Recent attempts for audit
    List<LoginAttempt> findByIdentifierOrderByAttemptedAtDesc(
        String identifier);
}
