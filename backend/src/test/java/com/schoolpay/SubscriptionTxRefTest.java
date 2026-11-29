package com.schoolpay;

import com.schoolpay.config.PaymentConfig;
import com.schoolpay.dto.SubscriptionPaymentInitResponse;
import com.schoolpay.dto.SubscriptionPaymentRequest;
import com.schoolpay.dto.SubscriptionResponse;
import com.schoolpay.exception.ResourceNotFoundException;
import com.schoolpay.exception.TenantAccessException;
import com.schoolpay.model.School;
import com.schoolpay.model.Subscription;
import com.schoolpay.repository.AdminRepository;
import com.schoolpay.repository.SchoolRepository;
import com.schoolpay.repository.SubscriptionRepository;
import com.schoolpay.service.NotificationCenterService;
import com.schoolpay.service.NotificationService;
import com.schoolpay.service.SubscriptionPaymentService;
import com.schoolpay.service.SubscriptionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collections;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class SubscriptionTxRefTest {

    private SubscriptionRepository subscriptionRepository;
    private SchoolRepository schoolRepository;
    private AdminRepository adminRepository;
    private PaymentConfig paymentConfig;
    private SubscriptionService subscriptionService;
    private NotificationCenterService notificationCenterService;
    private NotificationService notificationService;

    private SubscriptionPaymentService subscriptionPaymentService;

    private School testSchool;
    private Subscription testSubscription;

    @BeforeEach
    void setUp() {
        subscriptionRepository = Mockito.mock(SubscriptionRepository.class);
        schoolRepository = Mockito.mock(SchoolRepository.class);
        adminRepository = Mockito.mock(AdminRepository.class);
        paymentConfig = Mockito.mock(PaymentConfig.class);
        subscriptionService = Mockito.mock(SubscriptionService.class);
        notificationCenterService = Mockito.mock(NotificationCenterService.class);
        notificationService = Mockito.mock(NotificationService.class);

        subscriptionPaymentService = new SubscriptionPaymentService();
        ReflectionTestUtils.setField(subscriptionPaymentService, "subscriptionRepository", subscriptionRepository);
        ReflectionTestUtils.setField(subscriptionPaymentService, "schoolRepository", schoolRepository);
        ReflectionTestUtils.setField(subscriptionPaymentService, "adminRepository", adminRepository);
        ReflectionTestUtils.setField(subscriptionPaymentService, "paymentConfig", paymentConfig);
        ReflectionTestUtils.setField(subscriptionPaymentService, "subscriptionService", subscriptionService);
        ReflectionTestUtils.setField(subscriptionPaymentService, "notificationCenterService", notificationCenterService);
        ReflectionTestUtils.setField(subscriptionPaymentService, "notificationService", notificationService);

        testSchool = new School();
        testSchool.setId(10L);
        testSchool.setName("Test School");
        testSchool.setSubscriptionStatus("INACTIVE");

        testSubscription = new Subscription();
        testSubscription.setId(100L);
        testSubscription.setSchool(testSchool);
        testSubscription.setAmount(new BigDecimal("1500.00"));
        testSubscription.setStatus("UNPAID");
        testSubscription.setBillingMonth(10);
        testSubscription.setBillingYear(2026);
        testSubscription.setDueDate(LocalDate.of(2026, 10, 31));

        when(paymentConfig.isSandboxMode()).thenReturn(true);
        when(paymentConfig.isChapaEnabled()).thenReturn(true);
        when(paymentConfig.isChapaSandboxMode()).thenReturn(true);
        when(paymentConfig.isTelebirrEnabled()).thenReturn(true);
        com.schoolpay.gateway.GatewayRegistry mockRegistry = mock(com.schoolpay.gateway.GatewayRegistry.class);
        com.schoolpay.gateway.PaymentGatewayAdapter mockAdapter = mock(com.schoolpay.gateway.PaymentGatewayAdapter.class);
        when(mockAdapter.initiate(any())).thenAnswer(inv -> {
            com.schoolpay.gateway.PaymentInitiationRequest req = inv.getArgument(0);
            return com.schoolpay.gateway.PaymentInitResult.builder()
                    .txRef(req.getTxRef())
                    .checkoutUrl("https://checkout.chapa.co/test/" + req.getTxRef())
                    .amount(req.getAmount())
                    .currency("ETB")
                    .sandboxMode(true)
                    .build();
        });
        when(mockRegistry.getAdapter(anyString())).thenReturn(mockAdapter);
        ReflectionTestUtils.setField(subscriptionPaymentService, "gatewayRegistry", mockRegistry);
        when(subscriptionService.getBillingPeriod(anyInt(), anyInt())).thenReturn("October 2026");
        when(adminRepository.findBySchoolId(anyLong())).thenReturn(Collections.emptyList());
    }

    @Test
    void initiateSubscriptionPayment_storesTxRefInDedicatedColumn() {
        when(subscriptionRepository.findById(100L)).thenReturn(Optional.of(testSubscription));
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(invocation -> invocation.getArgument(0));

        SubscriptionPaymentRequest request = new SubscriptionPaymentRequest();
        request.setSubscriptionId(100L);
        request.setPaymentMethod("TELEBIRR");

        SubscriptionPaymentInitResponse response = subscriptionPaymentService.initiateSubscriptionPayment(request, 10L);

        assertNotNull(response);
        assertNotNull(response.getTxRef());
        assertTrue(response.getTxRef().startsWith("SPY-10-100-"));
        assertEquals(response.getTxRef(), testSubscription.getSubscriptionTxRef());
        verify(subscriptionRepository).save(testSubscription);
    }

    @Test
    void confirmSubscriptionPayment_findsBySubscriptionTxRef() {
        String txRef = "SPY-10-100-abc12345";
        testSubscription.setSubscriptionTxRef(txRef);

        when(subscriptionRepository.findBySubscriptionTxRef(txRef)).thenReturn(Optional.of(testSubscription));
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(schoolRepository.save(any(School.class))).thenAnswer(invocation -> invocation.getArgument(0));

        SubscriptionResponse mockResponse = new SubscriptionResponse();
        mockResponse.setStatus("PAID");
        when(subscriptionService.toResponse(testSubscription)).thenReturn(mockResponse);

        SubscriptionResponse result = subscriptionPaymentService.confirmSubscriptionPayment(txRef);

        assertNotNull(result);
        assertEquals("PAID", testSubscription.getStatus());
        assertNotNull(testSubscription.getPaidAt());
        assertEquals("ACTIVE", testSchool.getSubscriptionStatus());
        verify(subscriptionRepository).findBySubscriptionTxRef(txRef);
        verify(subscriptionRepository, never()).findByNotesContaining(anyString());
    }

    @Test
    void confirmSubscriptionPayment_fallsBackToNotesWhenTxRefNotFound() {
        String txRef = "SPY-10-100-legacy99";
        testSubscription.setSubscriptionTxRef(null);
        testSubscription.setNotes("Payment initiated: " + txRef);

        // Dedicated column returns empty
        when(subscriptionRepository.findBySubscriptionTxRef(txRef)).thenReturn(Optional.empty());
        // Fallback to notes succeeds
        when(subscriptionRepository.findByNotesContaining(txRef)).thenReturn(Optional.of(testSubscription));
        when(subscriptionRepository.save(any(Subscription.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(schoolRepository.save(any(School.class))).thenAnswer(invocation -> invocation.getArgument(0));

        SubscriptionResponse mockResponse = new SubscriptionResponse();
        mockResponse.setStatus("PAID");
        when(subscriptionService.toResponse(testSubscription)).thenReturn(mockResponse);

        SubscriptionResponse result = subscriptionPaymentService.confirmSubscriptionPayment(txRef);

        assertNotNull(result);
        assertEquals("PAID", testSubscription.getStatus());
        verify(subscriptionRepository).findBySubscriptionTxRef(txRef);
        verify(subscriptionRepository).findByNotesContaining(txRef);
    }

    @Test
    void confirmSubscriptionPayment_idempotentWhenAlreadyPaid() {
        String txRef = "SPY-10-100-alreadyPaid";
        testSubscription.setSubscriptionTxRef(txRef);
        testSubscription.setStatus("PAID");

        when(subscriptionRepository.findBySubscriptionTxRef(txRef)).thenReturn(Optional.of(testSubscription));

        SubscriptionResponse mockResponse = new SubscriptionResponse();
        mockResponse.setStatus("PAID");
        when(subscriptionService.toResponse(testSubscription)).thenReturn(mockResponse);

        SubscriptionResponse result = subscriptionPaymentService.confirmSubscriptionPayment(txRef);

        assertNotNull(result);
        assertEquals("PAID", result.getStatus());
        // Should not save subscription again or trigger school update
        verify(subscriptionRepository, never()).save(any(Subscription.class));
        verify(schoolRepository, never()).save(any(School.class));
    }

    @Test
    void getSubscriptionPaymentStatus_findsBySubscriptionTxRef() {
        String txRef = "SPY-10-100-status123";
        testSubscription.setSubscriptionTxRef(txRef);

        when(subscriptionRepository.findBySubscriptionTxRef(txRef)).thenReturn(Optional.of(testSubscription));

        SubscriptionResponse mockResponse = new SubscriptionResponse();
        mockResponse.setStatus("UNPAID");
        when(subscriptionService.toResponse(testSubscription)).thenReturn(mockResponse);

        SubscriptionResponse result = subscriptionPaymentService.getSubscriptionPaymentStatus(txRef, 10L);

        assertNotNull(result);
        verify(subscriptionRepository).findBySubscriptionTxRef(txRef);
        verify(subscriptionRepository, never()).findByNotesContaining(anyString());
    }

    @Test
    void getSubscriptionPaymentStatus_fallsBackToNotes() {
        String txRef = "SPY-10-100-statusLegacy";
        testSubscription.setSubscriptionTxRef(null);
        testSubscription.setNotes("Payment initiated: " + txRef);

        when(subscriptionRepository.findBySubscriptionTxRef(txRef)).thenReturn(Optional.empty());
        when(subscriptionRepository.findByNotesContaining(txRef)).thenReturn(Optional.of(testSubscription));

        SubscriptionResponse mockResponse = new SubscriptionResponse();
        mockResponse.setStatus("UNPAID");
        when(subscriptionService.toResponse(testSubscription)).thenReturn(mockResponse);

        SubscriptionResponse result = subscriptionPaymentService.getSubscriptionPaymentStatus(txRef, 10L);

        assertNotNull(result);
        verify(subscriptionRepository).findBySubscriptionTxRef(txRef);
        verify(subscriptionRepository).findByNotesContaining(txRef);
    }

    @Test
    void getSubscriptionPaymentStatus_throwsTenantAccessOnDifferentSchool() {
        String txRef = "SPY-10-100-differentSchool";
        testSubscription.setSubscriptionTxRef(txRef);

        when(subscriptionRepository.findBySubscriptionTxRef(txRef)).thenReturn(Optional.of(testSubscription));

        assertThrows(TenantAccessException.class, () ->
                subscriptionPaymentService.getSubscriptionPaymentStatus(txRef, 999L));
    }
}
