package com.schoolpay.repository;

import com.schoolpay.model.ImportJob;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ImportJobRepository extends JpaRepository<ImportJob, Long> {

    List<ImportJob> findBySchoolIdOrderByCreatedAtDesc(Long schoolId);

    Optional<ImportJob> findByIdAndSchoolId(Long id, Long schoolId);
}
