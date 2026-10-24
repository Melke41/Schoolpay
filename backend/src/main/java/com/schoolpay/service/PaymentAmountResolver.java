package com.schoolpay.service;

import com.schoolpay.model.ChargeStatus;
import com.schoolpay.model.SchoolPaymentSettings;
import com.schoolpay.model.StudentCharge;
import com.schoolpay.repository.SchoolPaymentSettingsRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;

@Component
@RequiredArgsConstructor
public class PaymentAmountResolver {

    private final SchoolPaymentSettingsRepository schoolPaymentSettingsRepository;

    public BigDecimal resolveAndValidateAmount(StudentCharge charge, BigDecimal clientAmount, Long schoolId) {
        if (charge == null) {
            throw new IllegalArgumentException("Charge cannot be null");
        }

        BigDecimal outstanding = charge.getAmountDue().subtract(charge.getAmountPaid()).setScale(2, RoundingMode.HALF_UP);

        if (outstanding.compareTo(BigDecimal.ZERO) <= 0
                || ChargeStatus.PAID.equals(charge.getStatus())
                || ChargeStatus.WAIVED.equals(charge.getStatus())
                || ChargeStatus.CANCELLED.equals(charge.getStatus())) {
            throw new RuntimeException("Fee already paid or settled for this month");
        }

        if (clientAmount == null) {
            return outstanding;
        }

        SchoolPaymentSettings settings = (schoolPaymentSettingsRepository != null)
                ? schoolPaymentSettingsRepository.findBySchoolId(schoolId).orElse(null)
                : null;
        boolean allowPartial = settings != null && Boolean.TRUE.equals(settings.getAllowPartialPayments());

        if (!allowPartial) {
            if (clientAmount.setScale(2, RoundingMode.HALF_UP).compareTo(outstanding) != 0) {
                throw new IllegalArgumentException("Partial payments are not enabled for this school");
            }
            return outstanding;
        }

        BigDecimal requested = clientAmount.setScale(2, RoundingMode.HALF_UP);
        if (requested.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Payment amount must be greater than zero");
        }
        if (settings != null && settings.getMinPartialAmount() != null && requested.compareTo(settings.getMinPartialAmount()) < 0) {
            throw new IllegalArgumentException("Payment amount must be at least ETB " + settings.getMinPartialAmount());
        }
        if (requested.compareTo(outstanding) > 0) {
            throw new IllegalArgumentException("Payment amount cannot exceed outstanding balance of ETB " + outstanding);
        }

        return requested;
    }
}
