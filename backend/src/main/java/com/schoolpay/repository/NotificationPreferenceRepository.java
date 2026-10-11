package com.schoolpay.repository;

import com.schoolpay.model.NotificationPreference;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface NotificationPreferenceRepository extends JpaRepository<NotificationPreference, Long> {
    Optional<NotificationPreference> findByAdminId(Long adminId);
    Optional<NotificationPreference> findByParentId(Long parentId);
}
