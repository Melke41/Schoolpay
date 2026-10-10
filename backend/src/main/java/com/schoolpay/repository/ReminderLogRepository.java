package com.schoolpay.repository;

import com.schoolpay.model.ReminderLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ReminderLogRepository extends JpaRepository<ReminderLog, Long> {
    List<ReminderLog> findBySchoolIdOrderBySentAtDesc(Long schoolId);
    List<ReminderLog> findBySchoolIdAndMonthAndYear(Long schoolId, Integer month, Integer year);
}
