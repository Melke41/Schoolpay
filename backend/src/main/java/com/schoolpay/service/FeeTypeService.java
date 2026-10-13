package com.schoolpay.service;

import com.schoolpay.dto.CreateFeeTypeRequest;
import com.schoolpay.dto.FeeTypeResponse;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.model.FeeType;
import com.schoolpay.model.School;
import com.schoolpay.repository.FeeTypeRepository;
import com.schoolpay.repository.SchoolRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class FeeTypeService {

    private final FeeTypeRepository feeTypeRepository;
    private final SchoolRepository schoolRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.schoolpay.util.InputSanitizer inputSanitizer;

    public FeeTypeResponse createFeeType(CreateFeeTypeRequest request, Long schoolId) {
        School school = schoolRepository.findById(schoolId)
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        String name = request.getName();
        java.math.BigDecimal amount = request.getAmount();
        if (inputSanitizer != null) {
            name = inputSanitizer.sanitizeText(request.getName());
            amount = inputSanitizer.sanitizeAmount(request.getAmount());
            if (request.getAcademicYear() != null && request.getAcademicYear().contains("-")) {
                try {
                    inputSanitizer.validateYear(Integer.parseInt(request.getAcademicYear().split("-")[0].trim()));
                } catch (NumberFormatException ignored) {}
            } else if (request.getAcademicYear() != null && !request.getAcademicYear().isBlank()) {
                try {
                    inputSanitizer.validateYear(Integer.parseInt(request.getAcademicYear().trim()));
                } catch (NumberFormatException ignored) {}
            }
        }

        FeeType fee = FeeType.builder()
                .school(school)
                .name(name)
                .amount(amount)
                .type(request.getType())
                .academicYear(request.getAcademicYear())
                .isActive(true)
                .build();

        FeeType saved = feeTypeRepository.save(fee);
        return mapToResponse(saved);
    }

    public List<FeeTypeResponse> getFeeTypesBySchool(Long schoolId) {
        return feeTypeRepository.findBySchoolId(schoolId)
                .stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    public List<FeeTypeResponse> getActiveFeeTypes(Long schoolId) {
        return feeTypeRepository.findBySchoolIdAndIsActiveTrue(schoolId)
                .stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    public FeeTypeResponse deactivateFeeType(Long id, Long schoolId) {
        FeeType fee = feeTypeRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Fee type not found"));
        verifyTenant(fee, schoolId);
        fee.setIsActive(false);
        FeeType saved = feeTypeRepository.save(fee);
        return mapToResponse(saved);
    }

    public FeeTypeResponse reactivateFeeType(Long id, Long schoolId) {
        FeeType fee = feeTypeRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Fee type not found"));
        verifyTenant(fee, schoolId);
        fee.setIsActive(true);
        FeeType saved = feeTypeRepository.save(fee);
        return mapToResponse(saved);
    }

    private void verifyTenant(FeeType fee, Long schoolId) {
        Long feeSchoolId = fee.getSchool() != null ? fee.getSchool().getId() : null;
        if (feeSchoolId == null || !feeSchoolId.equals(schoolId)) {
            throw new TenantAccessException("Access denied for this fee type");
        }
    }

    private FeeTypeResponse mapToResponse(FeeType fee) {
        return FeeTypeResponse.builder()
                .id(fee.getId())
                .schoolId(fee.getSchool() != null ? fee.getSchool().getId() : null)
                .name(fee.getName())
                .amount(fee.getAmount())
                .type(fee.getType())
                .academicYear(fee.getAcademicYear())
                .isActive(fee.getIsActive())
                .createdAt(fee.getCreatedAt())
                .build();
    }
}
