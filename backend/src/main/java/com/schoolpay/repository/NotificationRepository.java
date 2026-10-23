package com.schoolpay.repository;

import com.schoolpay.model.Notification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface NotificationRepository extends JpaRepository<Notification, Long> {

    List<Notification> findBySchoolIdOrderByCreatedAtDesc(Long schoolId);

    List<Notification> findBySchoolIdAndIsReadFalse(Long schoolId);

    Long countBySchoolIdAndIsReadFalse(Long schoolId);

    // Get latest N notifications
    List<Notification> findTop20BySchoolIdOrderByCreatedAtDesc(Long schoolId);

    java.util.Optional<Notification> findByIdAndSchoolId(Long id, Long schoolId);
}
