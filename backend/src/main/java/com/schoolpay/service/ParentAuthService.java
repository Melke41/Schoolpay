package com.schoolpay.service;

import com.schoolpay.dto.LinkedStudentInfo;
import com.schoolpay.dto.ParentAuthResponse;
import com.schoolpay.dto.ParentLoginRequest;
import com.schoolpay.dto.ParentRegisterRequest;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.exception.UnauthorizedException;
import com.schoolpay.model.Parent;
import com.schoolpay.model.RefreshToken;
import com.schoolpay.model.Student;
import com.schoolpay.repository.ParentRepository;
import com.schoolpay.repository.StudentRepository;
import com.schoolpay.util.JwtUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ParentAuthService {

    @org.springframework.beans.factory.annotation.Autowired private org.springframework.jdbc.core.JdbcTemplate identityDb;
    private final ParentRepository parentRepository;
    private final StudentRepository studentRepository;
    private final JwtUtil jwtUtil;
    private final BCryptPasswordEncoder passwordEncoder;
    private final NotificationService notificationService;
    private final RefreshTokenService refreshTokenService;
    private final RateLimitService rateLimitService;
    private final AuditLogService auditLogService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private com.schoolpay.util.InputSanitizer inputSanitizer;

    @Transactional
    public ParentAuthResponse registerParent(ParentRegisterRequest request, String ipAddress) {
        String name = request.getName();
        String phone = request.getPhone();
        if (inputSanitizer != null) {
            name = inputSanitizer.sanitizeName(request.getName());
            phone = inputSanitizer.sanitizePhone(request.getPhone());
        }

        if (rateLimitService != null) {
            rateLimitService.checkLoginRateLimit(phone);
        }

        // Check if phone already registered
        if (parentRepository.existsByPhone(phone)) {
            throw new RuntimeException("Phone number already registered");
        }

        // Verify request.pin equals request.confirmPin
        if (!request.getPin().equals(request.getConfirmPin())) {
            throw new RuntimeException("PIN and confirm PIN do not match");
        }

        // Verify pin is exactly 4 digits
        if (request.getPin() == null || !request.getPin().matches("\\d{4}")) {
            throw new IllegalArgumentException("PIN must be exactly 4 digits");
        }

        // Hash PIN with BCrypt
        String pinHash = passwordEncoder.encode(request.getPin());

        // Create Parent entity
        Parent parent = Parent.builder()
                .phone(phone)
                .name(name)
                .pinHash(pinHash)
                .isActive(true)
                .build();

        parent = parentRepository.save(parent);

        List<Student> matchingStudents = List.of();
        // Send welcome SMS
        notificationService.sendRegistrationWelcome(
            parent.getPhone(),
            parent.getName(),
            matchingStudents.isEmpty() ? "your child" : matchingStudents.get(0).getFullName()
        );

        // Generate JWT token (schoolId = 0L for parents)

        RefreshToken refreshToken = refreshTokenService.createRefreshToken(
                parent.getPhone(),
                "PARENT",
                0L,
                parent.getId()
        );

        List<LinkedStudentInfo> studentInfos = matchingStudents.stream()
                .map(this::mapToLinkedStudentInfo)
                .collect(Collectors.toList());

        return ParentAuthResponse.builder()
                .token(jwtUtil.generateToken(parent.getPhone(),0L,"PARENT",parent.getId(),refreshToken.getSessionKey()))
                .sessionId(refreshToken.getSessionKey())
                .refreshToken(refreshToken.getIssuedValue())
                .role("PARENT")
                .parentId(parent.getId())
                .name(parent.getName())
                .phone(parent.getPhone())
                .preferredLanguage(parent.getPreferredLanguage() != null ? parent.getPreferredLanguage() : "en")
                .students(studentInfos)
                .build();
    }

    public ParentAuthResponse registerParent(ParentRegisterRequest request) {
        return registerParent(request, null);
    }

    @Transactional
    public ParentAuthResponse loginParent(ParentLoginRequest request, String ipAddress) {
        String phone = request.getPhone();
        if (inputSanitizer != null) {
            phone = inputSanitizer.sanitizePhone(request.getPhone());
        }

        // Check account lockout first
        if (rateLimitService != null) {
            rateLimitService.checkAccountLocked(phone);
            // Check rate limit bucket
            rateLimitService.checkLoginRateLimit(phone);
        }

        // Find parent by phone
        final String sanitizedPhone = phone;
        Parent parent = parentRepository.findByPhone(phone)
                .orElseThrow(() -> {
                    if (rateLimitService != null) {
                        rateLimitService.recordLoginAttempt(sanitizedPhone, "PARENT", false, ipAddress);
                    }
                    if (auditLogService != null) {
                        auditLogService.logAuthEvent(
                            sanitizedPhone, "PARENT",
                            null, "LOGIN_FAILED", 
                            ipAddress, false, 
                            "Invalid phone or PIN");
                    }
                    return new UnauthorizedException("Invalid phone or PIN");
                });

        // If parent.isActive = false
        if (!Boolean.TRUE.equals(parent.getIsActive())) {
            if (rateLimitService != null) {
                rateLimitService.recordLoginAttempt(sanitizedPhone, "PARENT", false, ipAddress);
            }
            if (auditLogService != null) {
                auditLogService.logAuthEvent(
                    sanitizedPhone, "PARENT",
                    parent.getId(), "LOGIN_FAILED", 
                    ipAddress, false, 
                    "Account deactivated");
            }
            throw new UnauthorizedException("Invalid phone or PIN");
        }

        // Verify PIN using BCrypt.matches
        if (request.getRecoveryCode()!=null) {
            var locked=identityDb.queryForList("select id from parents where id=? and phone=? and is_active for update",
                    Long.class,parent.getId(),parent.getPhone());
            String digest=StaffFactor.digest(request.getRecoveryCode().trim().toUpperCase(java.util.Locale.ROOT));
            if (locked.isEmpty() || identityDb.update("""
                    delete from guardian_recovery where parent_id=? and code_digest=? and expires_at>now()
                    """,parent.getId(),digest)!=1) {
                if (rateLimitService!=null) rateLimitService.recordLoginAttempt(sanitizedPhone,"PARENT",false,ipAddress);
                throw new UnauthorizedException("Recovery could not be verified.");
            }
            if (passwordEncoder.matches(request.getPin(),parent.getPinHash()))
                throw new com.schoolpay.exception.ConflictException("Use a different PIN.");
            parent.setPinHash(passwordEncoder.encode(request.getPin()));
            parentRepository.saveAndFlush(parent);
        } else if (!passwordEncoder.matches(request.getPin(), parent.getPinHash())) {
            if (rateLimitService != null) {
                rateLimitService.recordLoginAttempt(sanitizedPhone, "PARENT", false, ipAddress);
            }
            if (auditLogService != null) {
                auditLogService.logAuthEvent(
                    sanitizedPhone, "PARENT",
                    parent.getId(), "LOGIN_FAILED", 
                    ipAddress, false, 
                    "Invalid phone or PIN");
            }
            throw new UnauthorizedException("Invalid phone or PIN");
        }

        // Record successful attempt
        if (rateLimitService != null) {
            rateLimitService.recordLoginAttempt(request.getPhone(), "PARENT", true, ipAddress);
        }
        if (auditLogService != null) {
            auditLogService.logAuthEvent(
                parent.getPhone(), "PARENT",
                parent.getId(), "LOGIN_SUCCESS", 
                ipAddress, true, null);
        }

        // Get all students linked to this parent
        List<Student> linkedStudents = studentRepository.findByParentIdAndIsActiveTrue(parent.getId());
        List<LinkedStudentInfo> studentInfos = linkedStudents.stream()
                .map(this::mapToLinkedStudentInfo)
                .collect(Collectors.toList());

        // Generate JWT token (schoolId = 0L for parents)

        RefreshToken refreshToken = refreshTokenService.createRefreshToken(
                parent.getPhone(),
                "PARENT",
                0L,
                parent.getId()
        );

        return ParentAuthResponse.builder()
                .token(jwtUtil.generateToken(parent.getPhone(),0L,"PARENT",parent.getId(),refreshToken.getSessionKey()))
                .sessionId(refreshToken.getSessionKey())
                .refreshToken(refreshToken.getIssuedValue())
                .role("PARENT")
                .parentId(parent.getId())
                .name(parent.getName())
                .phone(parent.getPhone())
                .preferredLanguage(parent.getPreferredLanguage() != null ? parent.getPreferredLanguage() : "en")
                .students(studentInfos)
                .build();
    }

    public ParentAuthResponse loginParent(ParentLoginRequest request) {
        return loginParent(request, null);
    }

    @Transactional(readOnly = true)
    public List<LinkedStudentInfo> getLinkedStudents(Long parentId) {
        parentRepository.findById(parentId)
                .orElseThrow(() -> new ResourceNotFoundException("Parent not found"));

        return studentRepository.findByParentIdAndIsActiveTrue(parentId).stream()
                .map(this::mapToLinkedStudentInfo)
                .collect(Collectors.toList());
    }

    private LinkedStudentInfo mapToLinkedStudentInfo(Student student) {
        return LinkedStudentInfo.builder()
                .studentId(student.getId())
                .studentName(student.getFullName())
                .grade(student.getGrade())
                .schoolId(student.getSchool() != null ? student.getSchool().getId() : null)
                .schoolName(student.getSchool() != null ? student.getSchool().getName() : null)
                .hasBus(student.getHasBus())
                .isActive(student.getIsActive())
                .build();
    }
}
