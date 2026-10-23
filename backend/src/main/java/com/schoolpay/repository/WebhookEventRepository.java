package com.schoolpay.repository;

import com.schoolpay.model.WebhookEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface WebhookEventRepository extends JpaRepository<WebhookEvent, Long> {
    Optional<WebhookEvent> findByGatewayAndPayloadHash(String gateway, String payloadHash);
    boolean existsByGatewayAndPayloadHash(String gateway, String payloadHash);
    boolean existsByGatewayAndEventId(String gateway, String eventId);
}
