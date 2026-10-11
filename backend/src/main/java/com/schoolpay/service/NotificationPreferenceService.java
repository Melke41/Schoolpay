package com.schoolpay.service;

import com.schoolpay.dto.NotificationPreferenceRequest;
import com.schoolpay.dto.NotificationPreferenceResponse;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.model.Admin;
import com.schoolpay.model.NotificationPreference;
import com.schoolpay.model.Parent;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.repository.NotificationPreferenceRepository;
import com.schoolpay.repository.ParentRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Slf4j
public class NotificationPreferenceService {

    @Autowired
    private NotificationPreferenceRepository preferenceRepository;

    @Autowired
    private AdminRepository adminRepository;

    @Autowired
    private ParentRepository parentRepository;

    @Transactional
    public NotificationPreferenceResponse getAdminPreferences(Long adminId) {
        NotificationPreference pref = preferenceRepository.findByAdminId(adminId)
                .orElseGet(() -> {
                    Admin admin = adminRepository.findById(adminId)
                            .orElseThrow(() -> new ResourceNotFoundException("Admin not found"));
                    NotificationPreference newPref = NotificationPreference.builder()
                            .admin(admin)
                            .notifyPaymentReceived(true)
                            .notifyStudentAdded(true)
                            .notifyReminderSent(true)
                            .notifySubscriptionExpiring(true)
                            .build();
                    return preferenceRepository.save(newPref);
                });

        return toResponse(pref);
    }

    @Transactional
    public NotificationPreferenceResponse updateAdminPreferences(Long adminId, NotificationPreferenceRequest request) {
        NotificationPreference pref = preferenceRepository.findByAdminId(adminId)
                .orElseGet(() -> {
                    Admin admin = adminRepository.findById(adminId)
                            .orElseThrow(() -> new ResourceNotFoundException("Admin not found"));
                    return NotificationPreference.builder()
                            .admin(admin)
                            .build();
                });

        if (request.getNotifyPaymentReceived() != null) {
            pref.setNotifyPaymentReceived(request.getNotifyPaymentReceived());
        }
        if (request.getNotifyStudentAdded() != null) {
            pref.setNotifyStudentAdded(request.getNotifyStudentAdded());
        }
        if (request.getNotifyReminderSent() != null) {
            pref.setNotifyReminderSent(request.getNotifyReminderSent());
        }
        if (request.getNotifySubscriptionExpiring() != null) {
            pref.setNotifySubscriptionExpiring(request.getNotifySubscriptionExpiring());
        }

        pref = preferenceRepository.save(pref);
        return toResponse(pref);
    }

    @Transactional
    public NotificationPreferenceResponse getParentPreferences(Long parentId) {
        NotificationPreference pref = preferenceRepository.findByParentId(parentId)
                .orElseGet(() -> {
                    Parent parent = parentRepository.findById(parentId)
                            .orElseThrow(() -> new ResourceNotFoundException("Parent not found"));
                    NotificationPreference newPref = NotificationPreference.builder()
                            .parent(parent)
                            .smsPaymentConfirmation(true)
                            .smsPaymentReminder(true)
                            .smsGeneralUpdates(true)
                            .build();
                    return preferenceRepository.save(newPref);
                });

        return toResponse(pref);
    }

    @Transactional
    public NotificationPreferenceResponse updateParentPreferences(Long parentId, NotificationPreferenceRequest request) {
        NotificationPreference pref = preferenceRepository.findByParentId(parentId)
                .orElseGet(() -> {
                    Parent parent = parentRepository.findById(parentId)
                            .orElseThrow(() -> new ResourceNotFoundException("Parent not found"));
                    return NotificationPreference.builder()
                            .parent(parent)
                            .build();
                });

        if (request.getSmsPaymentConfirmation() != null) {
            pref.setSmsPaymentConfirmation(request.getSmsPaymentConfirmation());
        }
        if (request.getSmsPaymentReminder() != null) {
            pref.setSmsPaymentReminder(request.getSmsPaymentReminder());
        }
        if (request.getSmsGeneralUpdates() != null) {
            pref.setSmsGeneralUpdates(request.getSmsGeneralUpdates());
        }

        pref = preferenceRepository.save(pref);
        return toResponse(pref);
    }

    public boolean shouldNotifyAdmin(Long adminId, String type) {
        if (adminId == null) return true;
        NotificationPreference pref = preferenceRepository.findByAdminId(adminId).orElse(null);
        if (pref == null) return true; // default true

        if ("PAYMENT_RECEIVED".equalsIgnoreCase(type)) {
            return Boolean.TRUE.equals(pref.getNotifyPaymentReceived());
        } else if ("STUDENT_ADDED".equalsIgnoreCase(type)) {
            return Boolean.TRUE.equals(pref.getNotifyStudentAdded());
        } else if ("REMINDER_SENT".equalsIgnoreCase(type)) {
            return Boolean.TRUE.equals(pref.getNotifyReminderSent());
        } else if ("SUBSCRIPTION_EXPIRING".equalsIgnoreCase(type) || "FEE_CONFIGURED".equalsIgnoreCase(type)) {
            return Boolean.TRUE.equals(pref.getNotifySubscriptionExpiring());
        }

        return true;
    }

    public boolean shouldSendSmsToParent(Long parentId, String type) {
        if (parentId == null) return true;
        NotificationPreference pref = preferenceRepository.findByParentId(parentId).orElse(null);
        if (pref == null) return true; // default true

        if ("payment_confirmation".equalsIgnoreCase(type)) {
            return Boolean.TRUE.equals(pref.getSmsPaymentConfirmation());
        } else if ("payment_reminder".equalsIgnoreCase(type)) {
            return Boolean.TRUE.equals(pref.getSmsPaymentReminder());
        } else if ("general".equalsIgnoreCase(type) || "registration_welcome".equalsIgnoreCase(type)) {
            return Boolean.TRUE.equals(pref.getSmsGeneralUpdates());
        }

        return true;
    }

    private NotificationPreferenceResponse toResponse(NotificationPreference p) {
        return NotificationPreferenceResponse.builder()
                .notifyPaymentReceived(p.getNotifyPaymentReceived())
                .notifyStudentAdded(p.getNotifyStudentAdded())
                .notifyReminderSent(p.getNotifyReminderSent())
                .notifySubscriptionExpiring(p.getNotifySubscriptionExpiring())
                .smsPaymentConfirmation(p.getSmsPaymentConfirmation())
                .smsPaymentReminder(p.getSmsPaymentReminder())
                .smsGeneralUpdates(p.getSmsGeneralUpdates())
                .build();
    }
}
