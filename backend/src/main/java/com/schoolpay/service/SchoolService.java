package com.schoolpay.service;

import com.schoolpay.dto.CreateSchoolRequest;
import com.schoolpay.dto.SchoolBrandingRequest;
import com.schoolpay.dto.SchoolBrandingResponse;
import com.schoolpay.dto.SchoolResponse;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.School;
import com.schoolpay.repository.SchoolRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class SchoolService {

    private final SchoolRepository schoolRepository;

    @Autowired(required = false)
    private com.schoolpay.util.InputSanitizer inputSanitizer;

    @Autowired(required = false)
    private FileStorageService fileStorageService;

    @Autowired(required = false)
    private AuditLogService auditLogService;

    public SchoolResponse createSchool(CreateSchoolRequest request) {
        String name = request.getName();
        String address = request.getAddress();
        String phone = request.getPhone();
        if (inputSanitizer != null) {
            name = inputSanitizer.sanitizeName(request.getName());
            address = inputSanitizer.sanitizeText(request.getAddress());
            phone = request.getPhone() != null
                ? inputSanitizer.sanitizePhone(request.getPhone())
                : null;
        }

        School school = School.builder()
                .name(name)
                .address(address)
                .phone(phone)
                .logoUrl(request.getLogoUrl())
                .subscriptionStatus("TRIAL")
                .subscriptionEndDate(LocalDate.now().plusDays(30))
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

    public SchoolResponse getSchoolById(Long id) {
        School school = schoolRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));
        return mapToResponse(school);
    }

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

    public SchoolBrandingResponse getSchoolBranding(Long schoolId) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));
        return mapToBrandingResponse(school);
    }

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

        if (primaryColor != null && !primaryColor.trim().isEmpty()) {
            primaryColor = primaryColor.trim();
            if (!primaryColor.matches("^#[0-9A-Fa-f]{6}$")) {
                throw new IllegalArgumentException("Invalid color format. Use hex: #RRGGBB");
            }
            school.setPrimaryColor(primaryColor);
        }

        if (name != null && !name.trim().isEmpty()) {
            school.setName(name.trim());
        }
        if (address != null) {
            school.setAddress(address.trim());
        }
        if (phone != null) {
            school.setPhone(phone.trim());
        }
        if (tagline != null) {
            school.setTagline(tagline.trim());
        }

        School savedSchool = schoolRepository.save(school);

        if (auditLogService != null) {
            auditLogService.logAdminAction(
                    actorPhone != null ? actorPhone : "SYSTEM",
                    "SCHOOL_ADMIN",
                    null,
                    schoolId,
                    "SCHOOL_BRANDING_UPDATED",
                    "SCHOOL",
                    schoolId,
                    null,
                    savedSchool,
                    null
            );
        }

        return mapToBrandingResponse(savedSchool);
    }

    public SchoolBrandingResponse uploadSchoolLogo(Long schoolId, MultipartFile file, String actorPhone) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        if (fileStorageService == null) {
            throw new IllegalStateException("File storage service is not available");
        }

        // If school already has a logo, delete old one
        if (school.getLogoUrl() != null && !school.getLogoUrl().trim().isEmpty()) {
            try {
                fileStorageService.deleteLogo(school.getLogoUrl());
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
                    null,
                    newLogoUrl,
                    null
            );
        }

        return mapToBrandingResponse(savedSchool);
    }

    public SchoolBrandingResponse deleteSchoolLogo(Long schoolId, String actorPhone) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        if (school.getLogoUrl() != null && !school.getLogoUrl().trim().isEmpty()) {
            if (fileStorageService != null) {
                try {
                    fileStorageService.deleteLogo(school.getLogoUrl());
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
                        null,
                        null,
                        null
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
                .subscriptionStatus(school.getSubscriptionStatus())
                .subscriptionEndDate(school.getSubscriptionEndDate())
                .build();
    }

    private SchoolResponse mapToResponse(School school) {
        return SchoolResponse.builder()
                .id(school.getId())
                .name(school.getName())
                .logoUrl(school.getLogoUrl())
                .address(school.getAddress())
                .phone(school.getPhone())
                .subscriptionStatus(school.getSubscriptionStatus())
                .subscriptionEndDate(school.getSubscriptionEndDate())
                .createdAt(school.getCreatedAt())
                .build();
    }
}
