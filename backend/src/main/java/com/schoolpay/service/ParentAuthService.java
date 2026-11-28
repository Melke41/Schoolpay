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

        // Find students where parentPhone = sanitized phone and link them
        List<Student> matchingStudents = studentRepository.findByParentPhone(phone);
        for (Student student : matchingStudents) {
            student.setParent(parent);
        }
        if (!matchingStudents.isEmpty()) {
            studentRepository.saveAll(matchingStudents);
        }

        // Send welcome SMS
        notificationService.sendRegistrationWelcome(
            parent.getPhone(),
            parent.getName(),
            matchingStudents.isEmpty() ? "your child" : matchingStudents.get(0).getFullName()
        );

        // Generate JWT token (schoolId = 0L for parents)
        String token = jwtUtil.generateToken(parent.getPhone(), 0L, "PARENT", parent.getId());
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
                .token(token)
                .refreshToken(refreshToken.getToken())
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
        if (!passwordEncoder.matches(request.getPin(), parent.getPinHash())) {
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

        // Link any matching students by phone that might not be linked yet
        List<Student> matchingStudents = studentRepository.findByParentPhone(parent.getPhone());
        boolean hasNewLinks = false;
        for (Student student : matchingStudents) {
            if (student.getParent() == null) {
                student.setParent(parent);
                hasNewLinks = true;
            }
        }
        if (hasNewLinks) {
            studentRepository.saveAll(matchingStudents);
        }

        // Get all students linked to this parent
        List<Student> linkedStudents = studentRepository.findByParentId(parent.getId());
        List<LinkedStudentInfo> studentInfos = linkedStudents.stream()
                .map(this::mapToLinkedStudentInfo)
                .collect(Collectors.toList());

        // Generate JWT token (schoolId = 0L for parents)
        String token = jwtUtil.generateToken(parent.getPhone(), 0L, "PARENT", parent.getId());
        RefreshToken refreshToken = refreshTokenService.createRefreshToken(
                parent.getPhone(),
                "PARENT",
                0L,
                parent.getId()
        );

        return ParentAuthResponse.builder()
                .token(token)
                .refreshToken(refreshToken.getToken())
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
