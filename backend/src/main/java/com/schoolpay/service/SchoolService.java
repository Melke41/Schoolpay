package com.schoolpay.service;

import com.schoolpay.dto.CreateSchoolRequest;
import com.schoolpay.dto.SchoolResponse;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.School;
import com.schoolpay.repository.SchoolRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class SchoolService {

    private final SchoolRepository schoolRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.schoolpay.util.InputSanitizer inputSanitizer;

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
