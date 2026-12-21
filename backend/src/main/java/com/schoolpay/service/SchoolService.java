package com.schoolpay.service;

import com.schoolpay.dto.CityBreakdown;
import com.schoolpay.dto.CreateSchoolRequest;
import com.schoolpay.dto.RegionalSummary;
import com.schoolpay.dto.SchoolBrandingRequest;
import com.schoolpay.dto.SchoolBrandingResponse;
import com.schoolpay.dto.SchoolResponse;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.CalendarType;
import com.schoolpay.model.School;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.StudentRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import com.schoolpay.util.AuditDiff;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@Slf4j
public class SchoolService {

    private final SchoolRepository schoolRepository;

    @Autowired(required = false)
    private StudentRepository studentRepository;

    @Autowired(required = false)
    private com.schoolpay.util.InputSanitizer inputSanitizer;

    @Autowired(required = false)
    private FileStorageService fileStorageService;

    @Autowired(required = false)
    private AuditLogService auditLogService;

    public SchoolService(SchoolRepository schoolRepository) {
        this.schoolRepository = schoolRepository;
    }

    @Autowired
    public SchoolService(
            SchoolRepository schoolRepository,
            @Autowired(required = false) StudentRepository studentRepository,
            @Autowired(required = false) com.schoolpay.util.InputSanitizer inputSanitizer,
            @Autowired(required = false) FileStorageService fileStorageService,
            @Autowired(required = false) AuditLogService auditLogService) {
        this.schoolRepository = schoolRepository;
        this.studentRepository = studentRepository;
        this.inputSanitizer = inputSanitizer;
        this.fileStorageService = fileStorageService;
        this.auditLogService = auditLogService;
    }

    public SchoolResponse createSchool(CreateSchoolRequest request) {
        String name = request.getName();
        String address = request.getAddress();
        String phone = request.getPhone();
        String city = request.getCity();
        String region = request.getRegion();
        if (inputSanitizer != null) {
            name = inputSanitizer.sanitizeName(request.getName());
            address = inputSanitizer.sanitizeText(request.getAddress());
            city = inputSanitizer.sanitizeText(request.getCity());
            region = inputSanitizer.sanitizeText(request.getRegion());
            phone = request.getPhone() != null
                ? inputSanitizer.sanitizePhone(request.getPhone())
                : null;
        }

        School school = School.builder()
                .name(name)
                .address(address)
                .phone(phone)
                .city(city)
                .region(region)
                .logoUrl(request.getLogoUrl())
                .calendarType(request.getCalendarType() != null ? request.getCalendarType() : CalendarType.ETHIOPIAN)
                .subscriptionStatus("TRIAL")
                .trialThrough(com.schoolpay.fee.DueDateCalculator.getTodayInAddis().plusDays(29))
                .subscriptionEndDate(com.schoolpay.fee.DueDateCalculator.getTodayInAddis().plusDays(29))
                .settlementMethod(request.getSettlementMethod() != null ? request.getSettlementMethod() : "VIA_SCHOOLPAY")
                .merchantAccountRef(request.getMerchantAccountRef())
                .build();

        School savedSchool = schoolRepository.save(school);
        return mapToResponse(savedSchool);
    }

    public List<SchoolResponse> getAllSchools() {
        return schoolRepository.findAll()
                .stream()
                .sorted((s1, s2) -> s2.getCreatedAt().compareTo(s1.getCreatedAt()))
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    @Cacheable(value = "school-info", key = "#id")
    public SchoolResponse getSchoolById(Long id) {
        School school = schoolRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));
        return mapToResponse(school);
    }

    @CacheEvict(value = "school-info", key = "#schoolId")
    public SchoolResponse updateSchoolSubscription(Long schoolId, String status) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        school.setSubscriptionStatus(status);

        if ("ACTIVE".equals(status)) {
            school.setSubscriptionEndDate(LocalDate.now().plusDays(30));
        } else if ("INACTIVE".equals(status)) {
            school.setSubscriptionEndDate(null);
        }

        School savedSchool = schoolRepository.save(school);
        return mapToResponse(savedSchool);
    }

    @CacheEvict(value = "school-info", key = "#schoolId")
    public void evictSchoolCache(Long schoolId) {
        log.debug("Evicted school-info cache for school {}", schoolId);
    }

    @Cacheable(value = "school-branding", key = "#schoolId")
    public SchoolBrandingResponse getSchoolBranding(Long schoolId) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));
        return mapToBrandingResponse(school);
    }

    @CacheEvict(value = "school-branding", key = "#schoolId")
    public SchoolBrandingResponse updateSchoolBranding(Long schoolId, SchoolBrandingRequest request, String actorPhone) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        String name = request.getName();
        String address = request.getAddress();
        String phone = request.getPhone();
        String tagline = request.getTagline();
        String primaryColor = request.getPrimaryColor();

        if (inputSanitizer != null) {
            if (name != null) name = inputSanitizer.sanitizeName(name);
            if (address != null) address = inputSanitizer.sanitizeText(address);
            if (phone != null) phone = inputSanitizer.sanitizePhone(phone);
            if (tagline != null) tagline = inputSanitizer.sanitizeText(tagline);
        }

        Map<String, Object> changes = new java.util.HashMap<>();
        if (primaryColor != null && !primaryColor.trim().isEmpty()) {
            primaryColor = primaryColor.trim();
            if (!primaryColor.matches("^#[0-9A-Fa-f]{6}$")) {
                throw new IllegalArgumentException("Invalid color format. Use hex: #RRGGBB");
            }
            if (!java.util.Objects.equals(school.getPrimaryColor(), primaryColor)) {
                changes.put("primaryColor", primaryColor);
            }
            school.setPrimaryColor(primaryColor);
        }

        if (name != null && !name.trim().isEmpty()) {
            if (!name.trim().equals(school.getName())) {
                changes.put("name", name.trim());
            }
            school.setName(name.trim());
        }
        if (address != null) {
            if (!java.util.Objects.equals(school.getAddress(), address.trim())) {
                changes.put("address", address.trim());
            }
            school.setAddress(address.trim());
        }
        if (phone != null) {
            if (!java.util.Objects.equals(school.getPhone(), phone.trim())) {
                changes.put("phone", phone.trim());
            }
            school.setPhone(phone.trim());
        }
        if (tagline != null) {
            if (!java.util.Objects.equals(school.getTagline(), tagline.trim())) {
                changes.put("tagline", tagline.trim());
            }
            school.setTagline(tagline.trim());
        }
        if (request.getCalendarType() != null) {
            if (school.getCalendarType() != request.getCalendarType()) {
                changes.put("calendarType", request.getCalendarType().name());
            }
            school.setCalendarType(request.getCalendarType());
        }

        School savedSchool = schoolRepository.save(school);

        if (auditLogService != null && !changes.isEmpty()) {
            auditLogService.logAdminAction(
                    actorPhone != null ? actorPhone : "SYSTEM",
                    "SCHOOL_ADMIN",
                    null,
                    schoolId,
                    "SCHOOL_BRANDING_UPDATED",
                    "SCHOOL",
                    schoolId,
                    null,
                    changes,
                    "system"
            );
        }

        return mapToBrandingResponse(savedSchool);
    }

    @CacheEvict(value = "school-branding", key = "#schoolId")
    public SchoolBrandingResponse uploadSchoolLogo(Long schoolId, MultipartFile file, String actorPhone) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        if (fileStorageService == null) {
            throw new IllegalStateException("File storage service is not available");
        }

        String oldLogoUrl = school.getLogoUrl();

        // If school already has a logo, delete old one
        if (school.getLogoUrl() != null && !school.getLogoUrl().trim().isEmpty()) {
            try {
                fileStorageService.deleteLogo(schoolId, school.getLogoUrl());
            } catch (Exception e) {
                log.warn("Failed to delete previous logo for school {}: {}", schoolId, e.getMessage());
            }
        }

        String newLogoUrl;
        try {
            newLogoUrl = fileStorageService.uploadLogo(schoolId, file);
        } catch (IOException e) {
            log.error("Failed to upload logo for school {}: {}", schoolId, e.getMessage());
            throw new RuntimeException("Failed to upload logo: " + e.getMessage(), e);
        }

        school.setLogoUrl(newLogoUrl);
        School savedSchool = schoolRepository.save(school);

        if (auditLogService != null) {
            auditLogService.logAdminAction(
                    actorPhone != null ? actorPhone : "SYSTEM",
                    "SCHOOL_ADMIN",
                    null,
                    schoolId,
                    "SCHOOL_LOGO_UPLOADED",
                    "SCHOOL",
                    schoolId,
                    AuditDiff.before("logoUrl", oldLogoUrl),
                    AuditDiff.after("logoUrl", newLogoUrl),
                    "system"
            );
        }

        return mapToBrandingResponse(savedSchool);
    }

    @CacheEvict(value = "school-branding", key = "#schoolId")
    public SchoolBrandingResponse deleteSchoolLogo(Long schoolId, String actorPhone) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        if (school.getLogoUrl() != null && !school.getLogoUrl().trim().isEmpty()) {
            String oldLogoUrl = school.getLogoUrl();
            if (fileStorageService != null) {
                try {
                    fileStorageService.deleteLogo(schoolId, school.getLogoUrl());
                } catch (Exception e) {
                    log.warn("Failed to delete logo for school {}: {}", schoolId, e.getMessage());
                }
            }
            school.setLogoUrl(null);
            School savedSchool = schoolRepository.save(school);

            if (auditLogService != null) {
                auditLogService.logAdminAction(
                        actorPhone != null ? actorPhone : "SYSTEM",
                        "SCHOOL_ADMIN",
                        null,
                        schoolId,
                        "SCHOOL_LOGO_DELETED",
                        "SCHOOL",
                        schoolId,
                        AuditDiff.before("logoUrl", oldLogoUrl),
                        AuditDiff.after("logoUrl", null),
                        "system"
                );
            }
            return mapToBrandingResponse(savedSchool);
        }

        return mapToBrandingResponse(school);
    }

    public SchoolBrandingResponse mapToBrandingResponse(School school) {
        return SchoolBrandingResponse.builder()
                .schoolId(school.getId())
                .name(school.getName())
                .address(school.getAddress())
                .phone(school.getPhone())
                .logoUrl(school.getLogoUrl())
                .tagline(school.getTagline())
                .primaryColor(school.getPrimaryColor() != null ? school.getPrimaryColor() : "#1A56DB")
                .calendarType(school.getCalendarType() != null ? school.getCalendarType() : CalendarType.ETHIOPIAN)
                .subscriptionStatus(school.getSubscriptionStatus())
                .subscriptionEndDate(school.getSubscriptionEndDate())
                .build();
    }

    public List<SchoolResponse> getSchoolsByRegion(String region) {
        return schoolRepository
            .findByRegionOrderByNameAsc(region)
            .stream()
            .map(this::mapToResponse)
            .collect(Collectors.toList());
    }

    public List<SchoolResponse> getSchoolsByCity(String city) {
        return schoolRepository
            .findByCityOrderByNameAsc(city)
            .stream()
            .map(this::mapToResponse)
            .collect(Collectors.toList());
    }

    public List<SchoolResponse> searchSchoolsByName(String name) {
        return schoolRepository
            .findByNameContainingIgnoreCase(name)
            .stream()
            .map(this::mapToResponse)
            .collect(Collectors.toList());
    }

    public List<RegionalSummary> getRegionalSummaries() {
        List<School> allSchools = schoolRepository.findAll();

        // Group by region
        Map<String, List<School>> byRegion = allSchools
            .stream()
            .filter(s -> s.getRegion() != null && !s.getRegion().trim().isEmpty())
            .collect(Collectors.groupingBy(s -> s.getRegion().trim()));

        List<RegionalSummary> summaries = new ArrayList<>();

        for (Map.Entry<String, List<School>> entry : byRegion.entrySet()) {
            String region = entry.getKey();
            List<School> schools = entry.getValue();

            RegionalSummary summary = new RegionalSummary();
            summary.setRegion(region);
            summary.setTotalSchools((long) schools.size());
            summary.setActiveSchools(schools.stream()
                .filter(s -> "ACTIVE".equalsIgnoreCase(s.getSubscriptionStatus()))
                .count());
            summary.setTrialSchools(schools.stream()
                .filter(s -> "TRIAL".equalsIgnoreCase(s.getSubscriptionStatus()))
                .count());
            summary.setInactiveSchools(schools.stream()
                .filter(s -> "INACTIVE".equalsIgnoreCase(s.getSubscriptionStatus()))
                .count());

            // Count active students across schools in region
            long totalStudents = schools.stream()
                .mapToLong(s -> studentRepository != null ? studentRepository.countBySchoolIdAndIsActiveTrue(s.getId()) : 0L)
                .sum();
            summary.setTotalStudents(totalStudents);

            // Group by city within region
            Map<String, Long> cityCounts = schools
                .stream()
                .filter(s -> s.getCity() != null && !s.getCity().trim().isEmpty())
                .collect(Collectors.groupingBy(
                    s -> s.getCity().trim(),
                    Collectors.counting()));

            List<CityBreakdown> cities = cityCounts
                .entrySet().stream()
                .map(e -> {
                    CityBreakdown cb = new CityBreakdown();
                    cb.setCity(e.getKey());
                    cb.setSchoolCount(e.getValue());
                    return cb;
                })
                .sorted((c1, c2) -> Long.compare(c2.getSchoolCount(), c1.getSchoolCount()))
                .collect(Collectors.toList());

            summary.setCities(cities);
            summaries.add(summary);
        }

        // Sort by total schools descending
        summaries.sort((a, b) -> Long.compare(b.getTotalSchools(), a.getTotalSchools()));

        return summaries;
    }

    public SchoolResponse toResponse(School school) {
        return mapToResponse(school);
    }

    @CacheEvict(value = "school-branding", key = "#schoolId")
    public SchoolResponse updateSchool(Long schoolId, com.schoolpay.dto.UpdateSchoolRequest request) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found with ID: " + schoolId));

        if (request.getName() != null && !request.getName().isBlank()) {
            school.setName(inputSanitizer != null ? inputSanitizer.sanitizeName(request.getName()) : request.getName().trim());
        }
        if (request.getAddress() != null) {
            school.setAddress(inputSanitizer != null ? inputSanitizer.sanitizeText(request.getAddress()) : request.getAddress().trim());
        }
        if (request.getPhone() != null) {
            school.setPhone(inputSanitizer != null ? inputSanitizer.sanitizePhone(request.getPhone()) : request.getPhone().trim());
        }
        if (request.getCity() != null) {
            school.setCity(inputSanitizer != null ? inputSanitizer.sanitizeText(request.getCity()) : request.getCity().trim());
        }
        if (request.getRegion() != null) {
            school.setRegion(inputSanitizer != null ? inputSanitizer.sanitizeText(request.getRegion()) : request.getRegion().trim());
        }
        if (request.getLogoUrl() != null) {
            school.setLogoUrl(request.getLogoUrl());
        }
        if (request.getSettlementMethod() != null && !request.getSettlementMethod().isBlank()) {
            school.setSettlementMethod(request.getSettlementMethod().trim());
        }
        if (request.getMerchantAccountRef() != null) {
            school.setMerchantAccountRef(request.getMerchantAccountRef().trim());
        }
        if (request.getCalendarType() != null) {
            school.setCalendarType(request.getCalendarType());
        }

        School saved = schoolRepository.save(school);
        return mapToResponse(saved);
    }

    private SchoolResponse mapToResponse(School school) {
        return SchoolResponse.builder()
                .id(school.getId())
                .name(school.getName())
                .logoUrl(school.getLogoUrl())
                .address(school.getAddress())
                .phone(school.getPhone())
                .city(school.getCity())
                .region(school.getRegion())
                .calendarType(school.getCalendarType() != null ? school.getCalendarType() : CalendarType.ETHIOPIAN)
                .subscriptionStatus(school.getSubscriptionStatus())
                .subscriptionEndDate(school.getSubscriptionEndDate())
                .settlementMethod(school.getSettlementMethod() != null ? school.getSettlementMethod() : "VIA_SCHOOLPAY")
                .merchantAccountRef(school.getMerchantAccountRef())
                .createdAt(school.getCreatedAt())
                .build();
    }
}
