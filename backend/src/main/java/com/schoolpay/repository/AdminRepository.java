package com.schoolpay.repository;

import com.schoolpay.model.Admin;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface AdminRepository extends JpaRepository<Admin, Long> {
    Optional<Admin> findByPhone(String phone);
    boolean existsByPhone(String phone);
    List<Admin> findBySchoolId(Long schoolId);
    Optional<Admin> findByPhoneAndIsActiveTrue(String phone);
}
