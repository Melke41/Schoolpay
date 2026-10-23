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
import com.schoolpay.util.AuditDiff;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@com.schoolpay.annotation.CrossTenantAccess(reason = "Performs cross-tenant detection in findFeeTypeScoped to trigger security audit on tenant mismatch")
public class FeeTypeService {

    private final FeeTypeRepository feeTypeRepository;
    private final SchoolRepository schoolRepository;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.schoolpay.util.InputSanitizer inputSanitizer;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private AuditLogService auditLogService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.schoolpay.util.SecurityUtil securityUtil;

    @org.springframework.cache.annotation.Caching(evict = {
        @CacheEvict(value = "fee-types", key = "#schoolId + '::all'"),
        @CacheEvict(value = "fee-types", key = "#schoolId + '::active'")
    })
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

    @Cacheable(value = "fee-types", key = "#schoolId + '::all'")
    public List<FeeTypeResponse> getFeeTypesBySchool(Long schoolId) {
        return feeTypeRepository.findBySchoolId(schoolId)
                .stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    @Cacheable(value = "fee-types", key = "#schoolId + '::active'")
    public List<FeeTypeResponse> getActiveFeeTypes(Long schoolId) {
        return feeTypeRepository.findBySchoolIdAndIsActiveTrue(schoolId)
                .stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    @org.springframework.cache.annotation.Caching(evict = {
        @CacheEvict(value = "fee-types", key = "#schoolId + '::all'"),
        @CacheEvict(value = "fee-types", key = "#schoolId + '::active'")
    })
    public FeeTypeResponse deactivateFeeType(Long id, Long schoolId) {
        FeeType fee = findFeeTypeScoped(id, schoolId);
        fee.setIsActive(false);
        FeeType saved = feeTypeRepository.save(fee);

        if (auditLogService != null) {
            String phone = null;
            String role = "SCHOOL_ADMIN";
            Long adminId = null;
            if (securityUtil != null) {
                try {
                    phone = securityUtil.getCurrentPhone();
                    role = securityUtil.getCurrentRole();
                    adminId = securityUtil.getCurrentAdminId();
                } catch (Exception ignored) {}
            }
            auditLogService.logAdminAction(
                phone, role, adminId, schoolId,
                "FEE_TYPE_DEACTIVATED", "FEE_TYPE", id,
                AuditDiff.before("isActive", true, "name", fee.getName()),
                AuditDiff.after("isActive", false, "name", fee.getName()),
                "system");
        }

        return mapToResponse(saved);
    }

    @org.springframework.cache.annotation.Caching(evict = {
        @CacheEvict(value = "fee-types", key = "#schoolId + '::all'"),
        @CacheEvict(value = "fee-types", key = "#schoolId + '::active'")
    })
    public FeeTypeResponse reactivateFeeType(Long id, Long schoolId) {
        FeeType fee = findFeeTypeScoped(id, schoolId);
        fee.setIsActive(true);
        FeeType saved = feeTypeRepository.save(fee);

        if (auditLogService != null) {
            String phone = null;
            String role = "SCHOOL_ADMIN";
            Long adminId = null;
            if (securityUtil != null) {
                try {
                    phone = securityUtil.getCurrentPhone();
                    role = securityUtil.getCurrentRole();
                    adminId = securityUtil.getCurrentAdminId();
                } catch (Exception ignored) {}
            }
            auditLogService.logAdminAction(
                phone, role, adminId, schoolId,
                "FEE_TYPE_REACTIVATED", "FEE_TYPE", id,
                AuditDiff.before("isActive", false, "name", fee.getName()),
                AuditDiff.after("isActive", true, "name", fee.getName()),
                "system");
        }

        return mapToResponse(saved);
    }

    private FeeType findFeeTypeScoped(Long feeTypeId, Long schoolId) {
        return feeTypeRepository.findByIdAndSchoolId(feeTypeId, schoolId)
                .orElseGet(() -> {
                    FeeType f = feeTypeRepository.findById(feeTypeId).orElse(null);
                    if (f != null) {
                        verifyTenant(f, schoolId);
                        return f;
                    }
                    throw new ResourceNotFoundException("Fee type not found");
                });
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
