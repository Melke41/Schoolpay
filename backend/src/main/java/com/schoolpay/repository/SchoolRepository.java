package com.schoolpay.repository;

import com.schoolpay.model.School;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface SchoolRepository extends JpaRepository<School, Long> {
    Optional<School> findByPhone(String phone);
    boolean existsByPhone(String phone);
    List<School> findBySubscriptionEndDate(LocalDate date);
    List<School> findBySubscriptionStatusIn(List<String> statuses);

    // Filter by region
    List<School> findByRegionOrderByNameAsc(String region);

    // Filter by city
    List<School> findByCityOrderByNameAsc(String city);

    // Filter by region and subscription status
    List<School> findByRegionAndSubscriptionStatus(String region, String subscriptionStatus);

    // Search by name
    List<School> findByNameContainingIgnoreCase(String name);

    // Get distinct regions that have schools
    @Query("SELECT DISTINCT s.region FROM School s WHERE s.region IS NOT NULL AND s.region <> '' ORDER BY s.region")
    List<String> findDistinctRegions();

    // Get distinct cities
    @Query("SELECT DISTINCT s.city FROM School s WHERE s.city IS NOT NULL AND s.city <> '' ORDER BY s.city")
    List<String> findDistinctCities();

    // Count schools by region
    @Query("SELECT s.region, COUNT(s) FROM School s WHERE s.region IS NOT NULL AND s.region <> '' GROUP BY s.region ORDER BY COUNT(s) DESC")
    List<Object[]> countSchoolsByRegion();

    Long countBySubscriptionStatus(String status);
}
