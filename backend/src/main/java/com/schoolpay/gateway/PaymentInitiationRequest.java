package com.schoolpay.gateway;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PaymentInitiationRequest {
    private String txRef;
    private BigDecimal amount;
    private Long schoolId;
    private Long studentId;
    private String studentName;
    private Long feeTypeId;
    private String feeTypeName;
    private Integer month;
    private Integer year;
    private String returnUrl;
    private String notifyUrl;
    private String paymentMethod;
    private String customerEmail;
    private String customerFirstName;
    private String customerLastName;
    private String customerPhone;
}
