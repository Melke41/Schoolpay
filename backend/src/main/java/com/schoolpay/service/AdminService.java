package com.schoolpay.service;

import com.schoolpay.dto.AdminResponse;
import com.schoolpay.dto.CreateAdminRequest;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.Admin;
import com.schoolpay.model.School;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.repository.SchoolRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AdminService {

    private final org.springframework.jdbc.core.JdbcTemplate staffDb;
    private final AdminRepository adminRepository;
    private final SchoolRepository schoolRepository;
    private final BCryptPasswordEncoder passwordEncoder;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private AuditLogService auditLogService;

    @org.springframework.transaction.annotation.Transactional
    public AdminResponse createAdmin(CreateAdminRequest request) {
        // Check if phone already exists
        if (adminRepository.findByPhone(request.getPhone()).isPresent()) {
            throw new RuntimeException("Phone number already registered");
        }

        // Find school
        School school = schoolRepository.findById(request.getSchoolId())
                .orElseThrow(() -> new ResourceNotFoundException("School not found"));

        // Serialize initial director selection with changes to school staff.
        lockSchool(school.getId());
        com.schoolpay.identity.PasswordPolicy.validate(request.getPassword(),request.getPhone());
        Admin admin = Admin.builder()
                .name(request.getName())
                .phone(request.getPhone())
                .passwordHash(passwordEncoder.encode(request.getPassword()))
                .temporaryPasswordExpires(java.time.Instant.now().plus(java.time.Duration.ofHours(24)))
                .role("SCHOOL_ADMIN")
                .staffProfile(adminRepository.findBySchoolId(school.getId()).isEmpty() ? "DIRECTOR" : "CASHIER")
                .school(school)
                .isActive(true)
                .build();

        Admin savedAdmin = adminRepository.save(admin);
        return mapToResponse(savedAdmin);
    }

    public List<AdminResponse> getAdminsBySchool(Long schoolId) {
        return adminRepository.findBySchoolId(schoolId)
                .stream()
                .sorted((a1, a2) -> a2.getCreatedAt().compareTo(a1.getCreatedAt()))
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    public List<AdminResponse> getAllAdmins() {
        return adminRepository.findAll()
                .stream()
                .filter(admin -> !"SUPER_ADMIN".equals(admin.getRole()))
                .sorted((a1, a2) -> a2.getCreatedAt().compareTo(a1.getCreatedAt()))
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    private void lockSchool(Long schoolId) {
        staffDb.queryForObject("select id from schools where id=? for update",Long.class,schoolId);
    }

    @org.springframework.transaction.annotation.Transactional
    public AdminResponse toggleAdminActive(Long adminId) {
        Long schoolId = staffDb.queryForList("""
                select school_id from admins where id=? and role='SCHOOL_ADMIN' and school_id is not null
                """,Long.class,adminId).stream().findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("School staff member not found"));
        lockSchool(schoolId);
        if (Boolean.TRUE.equals(staffDb.queryForObject("""
                select exists(select 1 from admins where school_id=? and role='SCHOOL_ADMIN'
                   and is_active and staff_profile='DIRECTOR' and id=?)
                   and not exists(select 1 from admins where school_id=? and role='SCHOOL_ADMIN'
                   and is_active and staff_profile='DIRECTOR' and id<>?)
                """,Boolean.class,schoolId,adminId,schoolId,adminId))) {
            throw new com.schoolpay.exception.ConflictException("Assign another active director first.");
        }
        Admin admin = adminRepository.findById(adminId)
                .orElseThrow(() -> new ResourceNotFoundException("Admin not found"));

        admin.setIsActive(!admin.getIsActive());
        Admin savedAdmin = adminRepository.save(admin);
        return mapToResponse(savedAdmin);
    }

    public com.schoolpay.dto.AdminProfileResponse getAdminProfile(Long adminId) {
        Admin admin = adminRepository.findById(adminId)
                .orElseThrow(() -> new ResourceNotFoundException("Admin not found"));
        return mapToProfileResponse(admin);
    }

    public com.schoolpay.dto.AdminProfileResponse updateAdminName(Long adminId, com.schoolpay.dto.UpdateProfileRequest request) {
        Admin admin = adminRepository.findById(adminId)
                .orElseThrow(() -> new ResourceNotFoundException("Admin not found"));
        admin.setName(request.getName());
        Admin savedAdmin = adminRepository.save(admin);
        return mapToProfileResponse(savedAdmin);
    }

    public void changePassword(Long adminId, com.schoolpay.dto.ChangePasswordRequest request) {
        Admin admin = adminRepository.findById(adminId)
                .orElseThrow(() -> new ResourceNotFoundException("Admin not found"));

        if (!passwordEncoder.matches(request.getCurrentPassword(), admin.getPasswordHash())) {
            throw new com.schoolpay.exception.UnauthorizedException("Current password is incorrect");
        }

        if (!request.getNewPassword().equals(request.getConfirmPassword())) {
            throw new RuntimeException("New password and confirm password do not match");
        }

        if (passwordEncoder.matches(request.getNewPassword(), admin.getPasswordHash())) {
            throw new RuntimeException("New password must be different from current password");
        }

        com.schoolpay.identity.PasswordPolicy.validate(request.getNewPassword(),admin.getPhone());
        admin.setTemporaryPasswordExpires(null);
        admin.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        adminRepository.save(admin);

        if (auditLogService != null) {
            auditLogService.logAdminAction(
                admin.getPhone(), admin.getRole(), 
                admin.getId(), 
                admin.getSchool() != null ? admin.getSchool().getId() : null,
                "PASSWORD_CHANGED", "ADMIN", admin.getId(),
                com.schoolpay.util.AuditDiff.before("password", "[REDACTED]"),
                com.schoolpay.util.AuditDiff.after("password", "[CHANGED]"),
                "system");
        }
    }

    private com.schoolpay.dto.AdminProfileResponse mapToProfileResponse(Admin admin) {
        School school = admin.getSchool();
        return com.schoolpay.dto.AdminProfileResponse.builder()
                .id(admin.getId())
                .name(admin.getName())
                .phone(admin.getPhone())
                .role(admin.getRole())
                .isActive(admin.getIsActive())
                .createdAt(admin.getCreatedAt())
                .schoolId(school != null ? school.getId() : null)
                .schoolName(school != null ? school.getName() : null)
                .schoolAddress(school != null ? school.getAddress() : null)
                .schoolPhone(school != null ? school.getPhone() : null)
                .subscriptionStatus(school != null ? school.getSubscriptionStatus() : null)
                .build();
    }

    private AdminResponse mapToResponse(Admin admin) {
        return AdminResponse.builder()
                .id(admin.getId())
                .name(admin.getName())
                .phone(admin.getPhone())
                .role(admin.getRole())
                .isActive(admin.getIsActive())
                .schoolId(admin.getSchool() != null ? admin.getSchool().getId() : null)
                .schoolName(admin.getSchool() != null ? admin.getSchool().getName() : null)
                .createdAt(admin.getCreatedAt())
                .build();
    }
}
