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

    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.data.jpa.repository.Query(
        value = "INSERT INTO webhook_events (gateway, event_id, payload_hash, outcome, received_at, processed_at) " +
                "VALUES (:gateway, :eventId, :payloadHash, :outcome, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP) " +
                "ON CONFLICT (gateway, payload_hash) DO NOTHING",
        nativeQuery = true
    )
    int insertOnConflictDoNothing(@org.springframework.data.repository.query.Param("gateway") String gateway,
                                  @org.springframework.data.repository.query.Param("eventId") String eventId,
                                  @org.springframework.data.repository.query.Param("payloadHash") String payloadHash,
                                  @org.springframework.data.repository.query.Param("outcome") String outcome);
}
