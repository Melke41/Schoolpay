package com.schoolpay.service;

import com.schoolpay.model.WebhookEvent;
import com.schoolpay.repository.WebhookEventRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
@Slf4j
public class WebhookEventService {

    private final WebhookEventRepository webhookEventRepository;

    /**
     * Attempts to record or reserve a webhook event in an isolated transaction.
     * Returns true if successfully inserted, or false if a duplicate key constraint was violated.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean recordEvent(String gateway, String eventId, String payloadHash, String outcome) {
        try {
            WebhookEvent event = WebhookEvent.builder()
                    .gateway(gateway)
                    .eventId(eventId)
                    .payloadHash(payloadHash)
                    .receivedAt(LocalDateTime.now())
                    .processedAt(LocalDateTime.now())
                    .outcome(outcome)
                    .build();
            webhookEventRepository.saveAndFlush(event);
            return true;
        } catch (DataIntegrityViolationException e) {
            log.info("Duplicate webhook event rejected by DB unique constraint for gateway {} and hash {}",
                    gateway, payloadHash);
            return false;
        } catch (Exception e) {
            log.warn("Unexpected exception recording webhook event: {}", e.getMessage());
            return false;
        }
    }

    /**
     * Updates an existing webhook event outcome in an isolated transaction.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void updateOutcome(String gateway, String payloadHash, String outcome) {
        try {
            webhookEventRepository.findByGatewayAndPayloadHash(gateway, payloadHash)
                    .ifPresent(event -> {
                        event.setOutcome(outcome);
                        event.setProcessedAt(LocalDateTime.now());
                        webhookEventRepository.saveAndFlush(event);
                    });
        } catch (Exception e) {
            log.warn("Failed to update webhook outcome: {}", e.getMessage());
        }
    }
}
