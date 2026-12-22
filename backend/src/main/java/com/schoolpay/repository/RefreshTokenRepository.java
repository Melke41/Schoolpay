package com.schoolpay.repository;

import com.schoolpay.model.RefreshToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface RefreshTokenRepository extends JpaRepository<RefreshToken, Long> {

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    Optional<RefreshToken> findByToken(String token);

    List<RefreshToken> findByUserPhoneAndIsRevokedFalse(String phone);

    @Transactional
    @Modifying
    void deleteByExpiresAtBefore(LocalDateTime now);

    @Transactional
    @Modifying
    @Query("UPDATE RefreshToken r SET r.isRevoked = true WHERE r.userPhone = :phone")
    void revokeAllByUserPhone(@Param("phone") String phone);
}
