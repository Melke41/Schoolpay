package com.schoolpay.repository;

import com.schoolpay.model.RefreshToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Repository
public interface RefreshTokenRepository extends JpaRepository<RefreshToken, Long> {

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    // Lock by stable id so a concurrent rotation cannot hide the row while we wait.
    @Query("select r from RefreshToken r where r.id=(select t.id from RefreshToken t where t.token=:digest)")
    Optional<RefreshToken> lockByPresentedToken(@Param("digest") String digest);

    List<RefreshToken> findByUserPhoneAndIsRevokedFalse(String phone);

    @Transactional
    @Modifying
    // Retain rotated digests for replay detection until the absolute session cutoff.
    @Query(value = """
            delete from refresh_tokens where expires_at <= localtimestamp
              or session_started <= now() - interval '12 hours'
              or (not is_revoked and last_activity <= now() - interval '15 minutes')
            """, nativeQuery = true)
    int deleteExpiredSessions();

    @Transactional
    @Modifying
    @Query("UPDATE RefreshToken r SET r.isRevoked = true WHERE r.userPhone = :phone")
    void revokeAllByUserPhone(@Param("phone") String phone);
}
