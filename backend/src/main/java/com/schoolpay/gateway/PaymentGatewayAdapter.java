package com.schoolpay.gateway;

import java.util.Map;

public interface PaymentGatewayAdapter {

    String getGatewayName();

    boolean supports(String paymentMethod);

    PaymentInitResult initiate(PaymentInitiationRequest request);

    GatewayWebhookResult parseWebhook(String payload, Map<String, String> headers);

    boolean verifyWebhookSignature(String payload, Map<String, String> headers);

    GatewayStatusResult queryStatus(String txRef);
}
