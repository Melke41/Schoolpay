package com.schoolpay.service;

import com.schoolpay.dto.ReviewRegistrationRequest;
import com.schoolpay.dto.SchoolRegistrationRequest;
import com.schoolpay.dto.SchoolRegistrationResponse;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.Admin;
import com.schoolpay.model.School;
import com.schoolpay.model.SchoolRegistration;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.repository.SchoolRegistrationRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.util.InputSanitizer;
import lombok.RequiredArgsConstructor;
import lombok.Setter;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Random;
import java.util.stream.Collectors;

@Service
@Slf4j
@RequiredArgsConstructor
public class SchoolRegistrationService {

    private final SchoolRegistrationRepository schoolRegistrationRepository;
    private final SchoolRepository schoolRepository;
    private final AdminRepository adminRepository;
    private final NotificationService notificationService;
    private final NotificationCenterService notificationCenterService;
    private final SubscriptionService subscriptionService;
    private final AuditLogService auditLogService;
    private final InputSanitizer inputSanitizer;
    private final PasswordEncoder passwordEncoder;
    private final EmailService emailService;

    @Setter
    @Value("${app.notification.channel:EMAIL}")
    private String notificationChannel = "DUAL";

    private boolean shouldSendSms(boolean emailSent) {
        if ("DUAL".equalsIgnoreCase(notificationChannel) || "SMS".equalsIgnoreCase(notificationChannel)) {
            return true;
        }
        return !emailSent;
    }

    @Transactional
    public SchoolRegistrationResponse submitRegistration(SchoolRegistrationRequest request) {
        // 1. Sanitize all inputs
        String cleanSchoolPhone = inputSanitizer.sanitizePhone(request.getSchoolPhone());
        String cleanContactPhone = inputSanitizer.sanitizePhone(request.getContactPhone());
        String cleanSchoolName = inputSanitizer.sanitizeText(request.getSchoolName());
        String cleanContactName = inputSanitizer.sanitizeText(request.getContactName());
        String cleanAddress = inputSanitizer.sanitizeText(request.getSchoolAddress());
        String cleanCity = inputSanitizer.sanitizeText(request.getCity());
        String cleanRegion = inputSanitizer.sanitizeText(request.getRegion());
        String cleanEmail = inputSanitizer.sanitizeText(request.getContactEmail());
        String cleanRole = inputSanitizer.sanitizeText(request.getContactRole());
        String cleanType = inputSanitizer.sanitizeText(request.getSchoolType());

        // 2. Check if school phone already registered
        if (schoolRepository.existsByPhone(cleanSchoolPhone)) {
            throw new RuntimeException("School with this phone already exists");
        }
        if (schoolRegistrationRepository.existsBySchoolPhone(cleanSchoolPhone)) {
            throw new RuntimeException("Registration already submitted for this school phone");
        }
        if (schoolRegistrationRepository.existsByContactPhone(cleanContactPhone)) {
            throw new RuntimeException("Registration already submitted for this contact phone");
        }

        // 3. Check if contact phone already used as admin
        if (adminRepository.existsByPhone(cleanContactPhone)) {
            throw new RuntimeException("This phone is already a SchoolPay admin");
        }

        // 4. Create SchoolRegistration with status=PENDING
        SchoolRegistration registration = SchoolRegistration.builder()
                .schoolName(cleanSchoolName)
                .schoolAddress(cleanAddress)
                .schoolPhone(cleanSchoolPhone)
                .schoolType(cleanType != null ? cleanType : "PRIVATE")
                .estimatedStudentCount(request.getEstimatedStudentCount())
                .city(cleanCity)
                .region(cleanRegion)
                .contactName(cleanContactName)
                .contactPhone(cleanContactPhone)
                .contactEmail(cleanEmail)
                .contactRole(cleanRole != null ? cleanRole : "Director")
                .status("PENDING")
                .build();

        // 5. Save
        SchoolRegistration saved = schoolRegistrationRepository.save(registration);

        // 6. Send notification to contact person (Email + SMS based on channel)
        boolean emailSent = false;
        if (saved.getContactEmail() != null && !saved.getContactEmail().trim().isEmpty() && emailService != null) {
            try {
                emailService.sendRegistrationReceivedEmail(
                        saved.getContactEmail().trim(),
                        saved.getContactName(),
                        saved.getSchoolName(),
                        saved.getId()
                );
                emailSent = true;
            } catch (Exception e) {
                log.error("Failed to send registration confirmation email: {}", e.getMessage());
            }
        }

        if (shouldSendSms(emailSent)) {
            String contactMessage = String.format(
                    "SchoolPay: Your registration for %s has been received. We will contact you within 24 hours. Ref: REG-%d",
                    saved.getSchoolName(), saved.getId()
            );
            try {
                notificationService.sendSms(saved.getContactPhone(), contactMessage, "registration_received");
            } catch (Exception e) {
                log.error("Failed to send registration confirmation SMS: {}", e.getMessage());
            }
        }

        // 7. Create notification for super admin
        String superAdminNotice = String.format(
                "New school registration: %s from %s",
                saved.getSchoolName(), saved.getCity()
        );
        try {
            notificationCenterService.createSuperAdminNotification(
                    "SCHOOL_REGISTRATION",
                    "New School Registration",
                    superAdminNotice,
                    saved.getId(),
                    "REGISTRATION"
            );
        } catch (Exception e) {
            log.error("Failed to create super admin notification: {}", e.getMessage());
        }

        // 8. Return response
        return toResponse(saved);
    }

    @Transactional
    public SchoolRegistrationResponse reviewRegistration(Long registrationId, ReviewRegistrationRequest request, String reviewerPhone) {
        SchoolRegistration reg = schoolRegistrationRepository.findById(registrationId)
                .orElseThrow(() -> new ResourceNotFoundException("School registration not found with ID: " + registrationId));

        if (!"PENDING".equalsIgnoreCase(reg.getStatus())) {
            throw new RuntimeException("Registration has already been reviewed (current status: " + reg.getStatus() + ")");
        }

        String action = request.getAction() != null ? request.getAction().trim().toUpperCase() : "";

        if ("APPROVE".equals(action)) {
            int trialDays = (request.getTrialDays() != null && request.getTrialDays() > 0)
                    ? request.getTrialDays()
                    : 30;
            BigDecimal subscriptionAmount = (request.getSubscriptionAmount() != null && request.getSubscriptionAmount().compareTo(BigDecimal.ZERO) > 0)
                    ? request.getSubscriptionAmount()
                    : BigDecimal.valueOf(1500);

            // 1. Create new School entity
            School school = School.builder()
                    .name(reg.getSchoolName())
                    .phone(reg.getSchoolPhone())
                    .address(reg.getSchoolAddress())
                    .city(reg.getCity())
                    .region(reg.getRegion())
                    .subscriptionStatus("TRIAL")
                    .subscriptionEndDate(LocalDate.now().plusDays(trialDays))
                    .build();
            school = schoolRepository.save(school);

            // 2. Create school admin
            String tempPassword = generateTempPassword();
            Admin admin = Admin.builder()
                    .name(reg.getContactName())
                    .phone(reg.getContactPhone())
                    .role("SCHOOL_ADMIN")
                    .passwordHash(passwordEncoder.encode(tempPassword))
                    .school(school)
                    .isActive(true)
                    .build();
            adminRepository.save(admin);

            // 3. Update registration
            reg.setStatus("APPROVED");
            reg.setApprovedAt(LocalDateTime.now());
            reg.setApprovedByPhone(reviewerPhone);
            reg.setCreatedSchoolId(school.getId());
            reg = schoolRegistrationRepository.save(reg);

            // 4. Generate subscription for current month
            try {
                LocalDate today = LocalDate.now();
                subscriptionService.createMonthlySubscription(
                        school.getId(),
                        today.getMonthValue(),
                        today.getYear(),
                        subscriptionAmount
                );
            } catch (Exception e) {
                log.warn("Notice: could not auto-generate first month subscription: {}", e.getMessage());
            }

            // 5. Send approval notification to contact person (Email + SMS based on channel)
            boolean emailSent = false;
            String portalUrl = "https://schoolpay.et/login";
            if (reg.getContactEmail() != null && !reg.getContactEmail().trim().isEmpty() && emailService != null) {
                try {
                    emailService.sendRegistrationApprovedEmail(
                            reg.getContactEmail().trim(),
                            reg.getContactName(),
                            reg.getSchoolName(),
                            reg.getContactPhone(),
                            tempPassword,
                            portalUrl
                    );
                    emailSent = true;
                } catch (Exception e) {
                    log.error("Failed to send approval email: {}", e.getMessage());
                }
            }

            if (shouldSendSms(emailSent)) {
                String approvalMessage = String.format(
                        "SchoolPay: Your school %s is approved! Login: phone=%s temp password=%s schoolpay.et",
                        reg.getSchoolName(), reg.getContactPhone(), tempPassword
                );
                try {
                    notificationService.sendSms(reg.getContactPhone(), approvalMessage, "registration_approved");
                } catch (Exception e) {
                    log.error("Failed to send approval SMS: {}", e.getMessage());
                }
            }

            // 6. Audit log
            try {
                auditLogService.log(
                        reviewerPhone,
                        "SUPER_ADMIN",
                        null,
                        school.getId(),
                        "SCHOOL_REGISTRATION_APPROVED",
                        "REGISTRATION",
                        reg.getId(),
                        null,
                        reg,
                        null,
                        "Approved school registration for " + reg.getSchoolName(),
                        true,
                        null
                );
            } catch (Exception e) {
                log.error("Failed to write audit log: {}", e.getMessage());
            }

            SchoolRegistrationResponse response = toResponse(reg);
            response.setTempPassword(tempPassword);
            return response;

        } else if ("REJECT".equals(action)) {
            if (request.getRejectionReason() == null || request.getRejectionReason().trim().isEmpty()) {
                throw new IllegalArgumentException("Rejection reason is required when rejecting a registration");
            }

            reg.setStatus("REJECTED");
            reg.setRejectionReason(request.getRejectionReason().trim());
            reg.setApprovedAt(LocalDateTime.now());
            reg.setApprovedByPhone(reviewerPhone);
            reg = schoolRegistrationRepository.save(reg);

            // Send rejection notification (Email + SMS based on channel)
            boolean emailSent = false;
            if (reg.getContactEmail() != null && !reg.getContactEmail().trim().isEmpty() && emailService != null) {
                try {
                    emailService.sendRegistrationRejectedEmail(
                            reg.getContactEmail().trim(),
                            reg.getContactName(),
                            reg.getSchoolName(),
                            reg.getRejectionReason()
                    );
                    emailSent = true;
                } catch (Exception e) {
                    log.error("Failed to send rejection email: {}", e.getMessage());
                }
            }

            if (shouldSendSms(emailSent)) {
                String rejectionMessage = String.format(
                        "SchoolPay: Your registration for %s was not approved. Reason: %s. Contact support@schoolpay.et for help.",
                        reg.getSchoolName(), reg.getRejectionReason()
                );
                try {
                    notificationService.sendSms(reg.getContactPhone(), rejectionMessage, "registration_rejected");
                } catch (Exception e) {
                    log.error("Failed to send rejection SMS: {}", e.getMessage());
                }
            }

            // Audit log
            try {
                auditLogService.log(
                        reviewerPhone,
                        "SUPER_ADMIN",
                        null,
                        null,
                        "SCHOOL_REGISTRATION_REJECTED",
                        "REGISTRATION",
                        reg.getId(),
                        null,
                        reg,
                        null,
                        "Rejected school registration for " + reg.getSchoolName() + ". Reason: " + reg.getRejectionReason(),
                        true,
                        null
                );
            } catch (Exception e) {
                log.error("Failed to write audit log: {}", e.getMessage());
            }

            return toResponse(reg);

        } else {
            throw new IllegalArgumentException("Invalid action: " + request.getAction() + ". Must be APPROVE or REJECT");
        }
    }

    private String generateTempPassword() {
        // Format: SP + 6 random digits
        // Example: SP847291
        String digits = String.format("%06d", new Random().nextInt(999999));
        return "SP" + digits;
    }

    public List<SchoolRegistrationResponse> getPendingRegistrations() {
        return schoolRegistrationRepository.findByStatusOrderByCreatedAtDesc("PENDING")
                .stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    public List<SchoolRegistrationResponse> getAllRegistrations() {
        return schoolRegistrationRepository.findAllByOrderByCreatedAtDesc()
                .stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    public SchoolRegistrationResponse getRegistrationById(Long id) {
        SchoolRegistration reg = schoolRegistrationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("School registration not found with ID: " + id));
        return toResponse(reg);
    }

    public long getPendingCount() {
        return schoolRegistrationRepository.countByStatus("PENDING");
    }

    private SchoolRegistrationResponse toResponse(SchoolRegistration r) {
        return SchoolRegistrationResponse.builder()
                .id(r.getId())
                .schoolName(r.getSchoolName())
                .schoolAddress(r.getSchoolAddress())
                .schoolPhone(r.getSchoolPhone())
                .schoolType(r.getSchoolType())
                .estimatedStudentCount(r.getEstimatedStudentCount())
                .city(r.getCity())
                .region(r.getRegion())
                .contactName(r.getContactName())
                .contactPhone(r.getContactPhone())
                .contactEmail(r.getContactEmail())
                .contactRole(r.getContactRole())
                .status(r.getStatus())
                .rejectionReason(r.getRejectionReason())
                .approvedAt(r.getApprovedAt())
                .createdSchoolId(r.getCreatedSchoolId())
                .createdAt(r.getCreatedAt())
                .timeAgo(getTimeAgo(r.getCreatedAt()))
                .build();
    }

    private String getTimeAgo(LocalDateTime createdAt) {
        if (createdAt == null) return "Just now";
        LocalDateTime now = LocalDateTime.now();
        long minutes = ChronoUnit.MINUTES.between(createdAt, now);
        if (minutes < 1) return "Just now";
        if (minutes < 60) return minutes + "m ago";

        long hours = ChronoUnit.HOURS.between(createdAt, now);
        if (hours < 24) return hours + "h ago";

        long days = ChronoUnit.DAYS.between(createdAt, now);
        return days + "d ago";
    }
}
