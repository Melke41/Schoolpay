package com.schoolpay.gateway;

import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class GatewayRegistry {

    private final List<PaymentGatewayAdapter> adapters;

    public GatewayRegistry(List<PaymentGatewayAdapter> adapters) {
        this.adapters = adapters;
    }

    public PaymentGatewayAdapter getAdapter(String paymentMethod) {
        if (paymentMethod == null || paymentMethod.isBlank()) {
            paymentMethod = "CHAPA"; // Default active payment method
        }
        final String method = paymentMethod.trim();
        return adapters.stream()
                .filter(adapter -> adapter.supports(method))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unsupported payment method: " + method));
    }

    public PaymentGatewayAdapter getAdapterByGatewayName(String gatewayName) {
        if (gatewayName == null || gatewayName.isBlank()) {
            gatewayName = "CHAPA";
        }
        final String name = gatewayName.trim();
        return adapters.stream()
                .filter(adapter -> adapter.getGatewayName().equalsIgnoreCase(name))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Unsupported gateway name: " + name));
    }
}
