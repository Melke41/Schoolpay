package com.schoolpay.util;

import com.schoolpay.repository.PaymentRepository;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class TxRefGenerator {

    public String generate(Long schoolId, Long studentId,
            Long feeTypeId, Integer month, Integer year) {
        // Format: SP-{schoolId}-{studentId}-{feeTypeId}-{month}-{year}-{uuid8}
        // Example: SP-3-2-1-10-2026-a3f9b2c1
        String uuid8 = UUID.randomUUID()
            .toString().replace("-", "").substring(0, 8);
        return String.format("SP-%d-%d-%d-%d-%d-%s",
            schoolId, studentId, feeTypeId, month, year, uuid8);
    }

    public boolean isDuplicate(String txRef,
            PaymentRepository paymentRepository) {
        return paymentRepository.findByTxRef(txRef).isPresent();
    }
}
