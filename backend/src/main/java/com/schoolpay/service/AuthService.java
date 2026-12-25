package com.schoolpay.service;

import com.schoolpay.dto.AdminLoginRequest;
import com.schoolpay.dto.AuthResponse;
import com.schoolpay.dto.ParentLoginRequest;
import com.schoolpay.exception.UnauthorizedException;
import com.schoolpay.model.Admin;
import com.schoolpay.model.RefreshToken;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.util.JwtUtil;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

@Service
@Slf4j
public class AuthService {

    private final AdminRepository adminRepository;
    private final JwtUtil jwtUtil;
    private final BCryptPasswordEncoder passwordEncoder;
    @org.springframework.beans.factory.annotation.Autowired private StaffFactor factors;
    private final RefreshTokenService refreshTokenService;
    private final RateLimitService rateLimitService;
    private final AuditLogService auditLogService;

    @Autowired(required = false)
    private com.schoolpay.util.InputSanitizer inputSanitizer;

    @Autowired(required = false)
    private com.schoolpay.util.LogMasker logMasker = new com.schoolpay.util.LogMasker();

    @Autowired(required = false)
    private com.schoolpay.monitoring.SchoolPayMetrics schoolPayMetrics;

    @Autowired
    public AuthService(AdminRepository adminRepository,
                       JwtUtil jwtUtil,
                       BCryptPasswordEncoder passwordEncoder,
                       RefreshTokenService refreshTokenService,
                       RateLimitService rateLimitService,
                       @Autowired(required = false) AuditLogService auditLogService) {
        this.adminRepository = adminRepository;
        this.jwtUtil = jwtUtil;
        this.passwordEncoder = passwordEncoder;
        this.refreshTokenService = refreshTokenService;
        this.rateLimitService = rateLimitService;
        this.auditLogService = auditLogService;
    }

    public AuthService(AdminRepository adminRepository,
                       JwtUtil jwtUtil,
                       BCryptPasswordEncoder passwordEncoder,
                       RefreshTokenService refreshTokenService,
                       RateLimitService rateLimitService) {
        this(adminRepository, jwtUtil, passwordEncoder, refreshTokenService, rateLimitService, null);
    }

    public AuthResponse loginAdmin(AdminLoginRequest request, String ipAddress) {
        String phone = request.getPhone();
        if (inputSanitizer != null) {
            phone = inputSanitizer.sanitizePhone(request.getPhone());
        }

        log.info("Login attempt for: {}", logMasker.maskPhone(phone));

        // Check account lockout first
        if (rateLimitService != null) {
            rateLimitService.checkAccountLocked(phone);
            // Check rate limit bucket
            rateLimitService.checkLoginRateLimit(phone);
        }

        final String sanitizedPhone = phone;
        try {
            Admin admin = adminRepository.findByPhone(sanitizedPhone)
                    .orElseThrow(() -> {
                        if (rateLimitService != null) {
                            rateLimitService.recordLoginAttempt(sanitizedPhone, "ADMIN", false, ipAddress);
                        }
                        if (auditLogService != null) {
                            auditLogService.logAuthEvent(
                                sanitizedPhone, "UNKNOWN",
                                null, "LOGIN_FAILED", 
                                ipAddress, false, 
                                "Invalid credentials");
                        }
                        return new UnauthorizedException("Invalid phone or password");
                    });

            if (!admin.getIsActive()) {
                if (rateLimitService != null) {
                    rateLimitService.recordLoginAttempt(sanitizedPhone, "ADMIN", false, ipAddress);
                }
                if (auditLogService != null) {
                    auditLogService.logAuthEvent(
                        sanitizedPhone, admin.getRole(),
                        admin.getId(), "LOGIN_FAILED", 
                        ipAddress, false, 
                        "Account deactivated");
                }
                throw new UnauthorizedException("Invalid phone or password");
            }

            boolean recovering = request.getRecoveryCode()!=null;
            if (!recovering && !passwordEncoder.matches(request.getPassword(), admin.getPasswordHash())) {
                // Record failed attempt
                if (rateLimitService != null) {
                    rateLimitService.recordLoginAttempt(sanitizedPhone, "ADMIN", false, ipAddress);
                }
                if (auditLogService != null) {
                    auditLogService.logAuthEvent(
                        sanitizedPhone, admin.getRole(),
                        admin.getId(), "LOGIN_FAILED", 
                        ipAddress, false, 
                        "Invalid credentials");
                }
                throw new UnauthorizedException("Invalid phone or password");
            }

            StaffFactor.Check check;
            try {
                if (recovering || admin.getTemporaryPasswordExpires()!=null) {
                    if (admin.getTemporaryPasswordExpires()!=null && !admin.getTemporaryPasswordExpires().isAfter(java.time.Instant.now()))
                        throw new UnauthorizedException("Invitation expired. Request a new one.");
                    String next=recovering ? request.getPassword() : request.getNewPassword();
                    if (next==null) {
                        var challenge=new AuthResponse();
                        challenge.setMfaStep("PASSWORD");
                        return challenge;
                    }
                    com.schoolpay.identity.PasswordPolicy.validate(next,sanitizedPhone);
                    if (!recovering && next.equals(request.getPassword()))
                        throw new com.schoolpay.exception.ConflictException("Choose a different password.");
                    String hash=passwordEncoder.encode(next);
                    check=recovering
                            ? factors.recoverPassword(admin.getId(),admin.getPasswordHash(),request.getRecoveryCode(),request.getFactorCode(),hash)
                            : factors.activate(admin.getId(),admin.getPasswordHash(),request.getFactorCode(),hash);
                    if (check.step()==null) {
                        admin.setPasswordHash(hash);
                        admin.setTemporaryPasswordExpires(null);
                    }
                } else {
                    check = factors.check(admin.getId(),request.getFactorCode());
                }
            } catch (UnauthorizedException failure) {
                if (rateLimitService!=null) rateLimitService.recordLoginAttempt(sanitizedPhone,"ADMIN",false,ipAddress);
                if (auditLogService!=null) auditLogService.logAuthEvent(sanitizedPhone,admin.getRole(),admin.getId(),
                        "LOGIN_FAILED",ipAddress,false,"Factor verification failed");
                throw failure;
            }
            if (check.step()!=null) {
                AuthResponse challenge = new AuthResponse();
                challenge.setMfaStep(check.step());
                challenge.setSetupKey(check.setup());
                return challenge;
            }
            // Record successful attempt
            if (rateLimitService != null) {
                rateLimitService.recordLoginAttempt(request.getPhone(), "ADMIN", true, ipAddress);
            }
            if (auditLogService != null) {
                auditLogService.logAuthEvent(
                    admin.getPhone(), admin.getRole(),
                    admin.getId(), "LOGIN_SUCCESS", 
                    ipAddress, true, null);
            }

            Long schoolId = admin.getSchool() != null ? admin.getSchool().getId() : 0L;
            RefreshToken refreshToken = refreshTokenService.issueStaff(admin,schoolId);
            String token = jwtUtil.generateToken(admin.getPhone(),schoolId,admin.getRole(),admin.getId(),refreshToken.getSessionKey());

            if (schoolPayMetrics != null) {
                schoolPayMetrics.recordLoginSuccess(admin.getRole());
            }

            AuthResponse result = new AuthResponse(token,refreshToken.getIssuedValue(),admin.getRole(),schoolId,admin.getName(),admin.getPhone());
            result.setStaffProfile(refreshToken.getStaffProfile());
            result.setSessionId(refreshToken.getSessionKey());
            result.setRecoveryCodes(check.recovery());
            return result;
        } catch (UnauthorizedException e) {
            if (schoolPayMetrics != null) {
                schoolPayMetrics.recordLoginFailure();
            }
            throw e;
        }
    }

    public AuthResponse loginAdmin(AdminLoginRequest request) {
        return loginAdmin(request, null);
    }

    public AuthResponse loginParent(ParentLoginRequest request) {
        throw new UnauthorizedException("Parent login coming soon");
    }
}
