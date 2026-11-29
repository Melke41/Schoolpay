# Payment State Machine, Webhook Security & Reconciliation Architecture

## 1. Overview
This document specifies the payment processing architecture for SchoolPay, covering the strict payment lifecycle state machine, gateway adapter layer, cryptographic webhook verification and replay defense, manual review queue, automated reconciliation, and settlement configuration.

---

## 2. Payment State Machine

All payment status mutations in SchoolPay are governed exclusively by `PaymentStateMachine`. Direct mutation (e.g., `payment.setStatus(...)`) across services is strictly forbidden and rejected. Illegal transitions trigger an `IllegalPaymentStateException` (HTTP 409 Conflict).

### State Transitions Diagram

```mermaid
stateDiagram-v2
    [*] --> PENDING: Payment Initiated
    PENDING --> PAID: Webhook Confirm / Reconciled / Admin
    PENDING --> FAILED: Gateway Failure Webhook
    PENDING --> EXPIRED: 30-min Timeout (Scheduler)
    PENDING --> CANCELLED: User/Admin Cancellation
    EXPIRED --> PAID: Manual Review Resolution (ADMIN_REVIEW only, non-blank reason)
    PAID --> REFUNDED: Admin Refund (Reserved)
    
    FAILED --> [*]: Terminal
    CANCELLED --> [*]: Terminal
    REFUNDED --> [*]: Terminal
```

> **Note on EXPIRED -> PAID:** `EXPIRED` is a terminal state for all general and automated sources (including `WEBHOOK`, `RECONCILIATION`, `SCHEDULER`, and `SYSTEM`). A late `PAID` webhook arriving for an `EXPIRED` payment **never** transitions the payment directly; it is quarantined in `payment_review_queue` as `LATE_PAYMENT`. Only an explicit manual review action by an administrator via `PaymentReviewService` may transition `EXPIRED -> PAID`, using transition source `ADMIN_REVIEW` and requiring a non-blank reason.

### Transition Table

| Current Status | Target Status | Allowed? | Trigger Sources | Description |
|---|---|---|---|---|
| `PENDING` | `PAID` | Yes | `WEBHOOK`, `RECONCILIATION`, `ADMIN` | Gateway confirmation or auto-reconciliation |
| `PENDING` | `FAILED` | Yes | `WEBHOOK`, `RECONCILIATION` | Explicit failure reported by gateway |
| `PENDING` | `EXPIRED` | Yes | `SCHEDULER` | 30-min pending payment expiry job |
| `PENDING` | `CANCELLED` | Yes | `ADMIN`, `SYSTEM` | Explicit cancellation |
| `EXPIRED` | `PAID` | **Conditional** | `ADMIN_REVIEW` only | Manual review resolution only; requires non-blank reason. Rejected for all other sources. |
| `PAID` | `REFUNDED` | Yes | `ADMIN` | Reserved for refund processing |
| `PAID` | Any other | No | — | Illegal (Throws 409) |
| `FAILED` | Any other | No | — | Terminal state (Throws 409) |
| `EXPIRED` | Any except `PAID` | No | — | Terminal state except explicit `ADMIN_REVIEW` resolution with reason |
| `CANCELLED` | Any other | No | — | Terminal state (Throws 409) |
| `REFUNDED` | Any other | No | — | Terminal state (Throws 409) |

Every transition automatically writes an immutable audit record to `payment_status_history` in the same database transaction:
- `payment_id`
- `from_status`
- `to_status`
- `reason`
- `source` (`WEBHOOK`, `ADMIN`, `ADMIN_REVIEW`, `SCHEDULER`, `RECONCILIATION`, `SYSTEM`)
- `created_at`

---

## 3. Webhook Security Pipeline

Webhooks are processed through `PaymentProcessingService` following a zero-trust, defense-in-depth pipeline:

```mermaid
sequenceDiagram
    autonumber
    actor Gateway as Payment Gateway
    participant Endpoint as /api/payments/webhook/{gateway}
    participant Adapter as GatewayAdapter
    participant DB as PostgreSQL (V4)
    participant SM as PaymentStateMachine
    participant Queue as ReviewQueue

    Gateway->>Endpoint: POST Webhook (Raw Payload + Headers)
    Endpoint->>Adapter: verifyWebhookSignature(rawPayload, headers)
    alt Invalid / Missing Signature (Prod)
        Adapter-->>Endpoint: Invalid
        Endpoint-->>Gateway: HTTP 401 Unauthorized (Audit log: WEBHOOK_REJECTED)
    else Signature Valid / Sandbox
        Endpoint->>DB: Check & Record WebhookEvent (SHA-256 Hash Replay Check)
        alt Duplicate Payload / Event ID
            DB-->>Endpoint: Duplicate
            Endpoint-->>Gateway: HTTP 200 OK (Idempotent, no mutations)
        else New Event
            Endpoint->>Adapter: parseWebhook(rawPayload)
            Endpoint->>DB: Fetch Payment by txRef
            alt txRef Unknown
                Endpoint->>Queue: Add to payment_review_queue (UNKNOWN_TXREF)
            else Amount Mismatch (gateway amount != expected fee amount)
                Endpoint->>Queue: Add to payment_review_queue (AMOUNT_MISMATCH)
            else Status is EXPIRED (Late Payment)
                Endpoint->>Queue: Add to payment_review_queue (LATE_PAYMENT)
            else Valid PENDING Payment
                Endpoint->>SM: transition(payment, PAID, WEBHOOK)
                SM->>DB: Update Payment & Insert payment_status_history
                Endpoint->>Gateway: HTTP 200 OK
            end
        end
    end
```

### Security Guarantees:
1. **Signature Verification Precedes DB Access**: In production, missing or invalid cryptographic signatures immediately fail with HTTP 401 before any database reads or writes occur.
2. **Replay Protection via SHA-256 Payload Hash**: Raw payload SHA-256 hash and gateway event IDs are tracked in `webhook_events` with unique constraints. Duplicates return idempotent 200 OK with zero mutations.
3. **Amount Tamper Defense**: The gateway amount is strictly validated against the internal expected fee (`payment.feeType.amount`). Any discrepancy prevents marking `PAID` and routes to manual review.
4. **Log Masking**: No raw payloads, customer phone numbers, or credit card info are logged (filtered via `LogMasker`).

---

## 4. Manual Review Queue

Unsafe or ambiguous payment events are never silently accepted nor silently discarded. Instead, they are quarantined in `payment_review_queue`:
- `LATE_PAYMENT`: A `PAID` webhook arrived after the payment expired.
- `AMOUNT_MISMATCH`: The amount paid on the gateway does not match the fee schedule.
- `UNKNOWN_TXREF`: A webhook arrived for an unrecognized reference.
- `STATUS_CONFLICT`: Discrepancy discovered during reconciliation (e.g. local `PAID` vs remote `FAILED`).

### Super Admin Operations:
- **List Reviews**: `GET /api/superadmin/payment-reviews` (paginated, filterable by status `OPEN` or `RESOLVED`).
- **Resolve Review**: `PUT /api/superadmin/payment-reviews/{id}/resolve`
  - Action `ACCEPT_PAYMENT`: Executes state transition to `PAID` via `PaymentStateMachine` (source: `ADMIN`), sends parent SMS notification, and closes review item with mandatory audit resolution note.
  - Action `REJECT_PAYMENT`: Closes the review item without changing payment status, logging the resolution note for compliance.

---

## 5. Daily Reconciliation Job

Scheduled daily at **02:30 Africa/Addis_Ababa**:
1. Checks all payments created within the last 3 days that are currently `PENDING` or `PAID`.
2. Queries the gateway's status API via `adapter.queryStatus(txRef)`.
3. **Safe Mismatches**:
   - Local: `PENDING`, Gateway: `PAID` $\rightarrow$ Auto-resolved to `PAID` via `PaymentStateMachine` (source `RECONCILIATION`), notification dispatched.
4. **Unsafe Mismatches**:
   - Local: `PAID`, Gateway: `FAILED` or `EXPIRED` $\rightarrow$ Local payment is NOT silently modified; quarantined in `payment_review_queue` under reason `STATUS_CONFLICT` for human investigation.
5. **Advisory Locking**:
   - Guarded by PostgreSQL session-level advisory lock (`RECONCILIATION_LOCK_ID = 987654321L`) on a dedicated database connection. Multi-instance deployments cannot double-execute.
6. **Fault Tolerance**: An error on one transaction is recorded and skipped without aborting the batch run.
7. **Audit Record**: Results are stored in `reconciliation_runs` (checked, matched, fixed, flagged, duration, status).
8. Super Admin can trigger manual run via `POST /api/superadmin/reconciliation/run`.

---

## 6. Pending Payment Expiry Hardening

Scheduled every 10 minutes:
1. Identifies payments in `PENDING` status older than 30 minutes.
2. Guarded by PostgreSQL advisory lock (`EXPIRY_JOB_LOCK_ID = 987654322L`).
3. **Before expiring**, calls `adapter.queryStatus(txRef)`:
   - If gateway reports `PAID`, transitions to `PAID` via `RECONCILIATION`.
   - If gateway query fails or times out, payment is **left PENDING** for the next cycle to avoid erroneously expiring a legitimate payment.
   - If gateway confirms unpaid or still pending, transitions to `EXPIRED`.

---

## 7. Settlement Configuration & Legal Note

The `schools` table has two configuration columns (Flyway V4):
- `settlement_method`: `VIA_SCHOOLPAY` (default) or `DIRECT_TO_SCHOOL`.
- `merchant_account_ref`: Merchant ID / account identifier at Telebirr or CBE.

> [!CAUTION]
> **Legal & Regulatory Compliance Note (VIA_SCHOOLPAY Aggregation)**:
> Under the National Bank of Ethiopia (NBE) Payment Instrument Issuer and Payment System Operator directives, collecting funds on behalf of multiple merchants and subsequently disbursing them qualifies as payment aggregation / third-party payment processing.
> Before deploying `VIA_SCHOOLPAY` settlement in production with real money:
> 1. Consult a qualified financial regulatory attorney in Ethiopia.
> 2. Confirm licensing requirements with the National Bank of Ethiopia (Payment System Settlement Directorate).
> 3. Alternatively, configure schools with `DIRECT_TO_SCHOOL` where each school holds its own direct merchant account with Ethio Telecom (Telebirr) and CBE Birr.

---

## 8. Gateway Adapter Integration Checklist

When onboarding a new payment provider or completing real Telebirr / CBE integration:
- [ ] Implement `com.schoolpay.gateway.PaymentGatewayAdapter`.
- [ ] `supports(paymentMethod)`: Define matching method identifier.
- [ ] `initiate(request)`: Format initiation request according to gateway specification.
- [ ] `verifyWebhookSignature(rawPayload, headers)`: Implement constant-time cryptographic verification (HMAC or RSA). Reject empty/missing signatures when not in sandbox mode.
- [ ] `parseWebhook(rawPayload, headers)`: Map payload to `GatewayWebhookResult` (txRef, eventId, amount, status).
- [ ] `queryStatus(txRef)`: Implement remote status inquiry endpoint.
- [ ] Register adapter bean in Spring context (automatically picked up by `GatewayRegistry`).

---

## 9. GATEWAY DOCS NEEDED

The following technical specifications, credentials, and documentation items must be formally requested and obtained from Ethio Telecom (Telebirr) and Commercial Bank of Ethiopia (CBE Birr) developer support before switching from sandbox to live production (`payment.telebirr.sandbox-mode=false` and `payment.telebirr.cbe-sandbox-mode=false`):

### A. Ethio Telecom — Telebirr Production Specifications
*(Source: `TelebirrGatewayAdapter.java`)*
- [ ] **Payment Initiation Endpoint & Encryption**:
  - Official production API endpoint URL for checkout order creation (H5 / SuperApp / Web).
  - Public RSA key for payload encryption (if payload encryption is required prior to transport).
  - Exact JSON payload structure and merchant parameters (`appId`, `shortCode`, `notifyUrl`, `returnUrl`, `outTradeNo`, `subject`, `totalAmount`).
- [ ] **Cryptographic Webhook Signature Scheme**:
  - Exact HTTP header key used to deliver webhook signatures (e.g. `X-Telebirr-Signature` vs `sign` inside JSON payload).
  - Hashing algorithm: Confirmation whether Telebirr uses HMAC-SHA256 with an `appKey` or RSA-SHA256 with Telebirr's official public certificate.
  - Canonical string construction format: Order of fields concatenated to calculate/verify the cryptographic digest.
- [ ] **Order Status Inquiry Endpoint**:
  - Production API endpoint for query status (`adapter.queryStatus(txRef)`).
  - Authentication headers, merchant signature requirements on inquiry requests, and expected JSON response status values (`SUCCESS`, `FAIL`, `PENDING`).
- [ ] **Test Sandbox Credentials**:
  - Dedicated partner merchant sandbox account credentials (test phone, test PIN, test appId, and shortCode) for staging end-to-end verification.
- [ ] **Settlement Rules & Transaction Fees**:
  - Daily settlement settlement cycle (T+1 vs instant payout).
  - Ethio Telecom per-transaction merchant commission rates and chargeback/refund procedures.

### B. Commercial Bank of Ethiopia — CBE Birr Production Specifications
*(Source: `CbeGatewayAdapter.java`)*
- [ ] **Payment Initiation Endpoint & Credentials**:
  - Official CBE Birr checkout initiation API endpoint URL.
  - Merchant credentials format (`cbeAppId`, `cbeAppKey`, `cbeMerchantId`) and payload encryption format.
- [ ] **Webhook Signature Verification**:
  - Official signature header name (e.g. `X-CBE-Signature` vs in-payload signature attribute).
  - Signing algorithm (HMAC-SHA256 / SHA256withRSA) and secret key or public certificate.
  - Webhook payload schema: Field mapping for transaction reference, CBE transaction ID, amount, and payment timestamp.
- [ ] **Status Inquiry API**:
  - Dedicated order status inquiry endpoint, request headers, query parameters, and response status codes.
- [ ] **Settlement & Regulatory Compliance**:
  - Settlement schedule for direct-to-school merchant bank accounts versus third-party aggregation account.
  - CBE fee schedule per transaction and dispute resolution contact windows.

---

## 10. Platform Fee Accounting & Money Flows (Step 6C)

### A. Core Invariants
1. **Principal Preservation**:
   - `payment.amount` is **ALWAYS** the pure school tuition/fee principal.
   - `charge.amount_paid` is **ONLY** credited with the principal amount (`payment.amount`). The platform fee is never credited to the student charge.
2. **Gross Amount to Gateway**:
   - The total amount sent to the gateway (Telebirr, CBE) and reported by the gateway webhook is `payment.grossAmount`.
   - In `ADDED_TO_PARENT` mode: `grossAmount = principal + platformFeeAmount`.
   - In `DEDUCTED_FROM_SCHOOL` or `NONE` mode: `grossAmount = principal` (`platformFeeAmount = 0` added to parent).
3. **Fee Snapshots at Initiation**:
   - Every digital payment takes an immutable snapshot at initiation:
     - `fee_mode_snapshot`: `NONE`, `ADDED_TO_PARENT`, `DEDUCTED_FROM_SCHOOL`
     - `fee_percent_snapshot`: Configured percentage (0–10%)
     - `fee_flat_snapshot`: Configured flat amount
     - `platform_fee_amount`: Calculated fee
     - `gross_amount`: Total gross charged to the payer
   - Subsequent changes to school fee settings never retroactively alter existing payments or ledger records.
4. **Platform Fee Ledger Design (Single Row per Payment)**:
   - `platform_fee_ledger` has a `UNIQUE(payment_id)` constraint.
   - When a digital payment transitions `PENDING -> PAID`, exactly one ledger row is created with `status = 'ACCRUED'`.
   - If the payment is later refunded (`PAID -> REFUNDED`), the existing row is transitioned to `status = 'VOIDED'` and `voided_at = NOW()`.
   - Rows are never physically deleted.
   - Cash and subscription payments are completely excluded from the platform fee ledger (`fee = 0`).


---

## 11. Chapa Hosted Checkout Integration (ETB)

SchoolPay uses **Chapa Hosted Standard Checkout** (`https://developer.chapa.co/`) as its active digital payment gateway for both parent tuition payments and school SaaS subscription billing. Direct Telebirr and CBE Birr initiation rails are disabled by default (`payment.telebirr.enabled=false`, `payment.cbe.enabled=false`) while their adapters and webhook handlers remain intact.

### Official Chapa Endpoints & Verification Flow
1. **Initialize (`POST {CHAPA_BASE_URL}/transaction/initialize`)**:
   - Authenticated with `Authorization: Bearer <CHAPA_SECRET_KEY>`.
   - Sends `amount` (gross ETB), `currency: "ETB"`, `tx_ref` (validated `<= 50` chars, `[A-Za-z0-9._-]+`), `callback_url`, `return_url` (with `?txRef=...`), customer details, and `customization`.
   - Returns Chapa's hosted `checkout_url`. Never redirects to `return_url` as if it were a checkout.
   - Server-side HTTP timeouts are enforced via `CHAPA_CONNECT_TIMEOUT_MS` (default `5000`) and `CHAPA_READ_TIMEOUT_MS` (default `15000`).
2. **Webhook Security & Verify-Before-Paid**:
   - Endpoint: `POST /api/payments/webhook/chapa` (parent tuition) and `POST /api/admin/subscription/payment/webhook` (subscriptions).
   - Verifies HMAC-SHA256 over the **raw** request body using `CHAPA_WEBHOOK_SECRET` against `x-chapa-signature` (or `Chapa-Signature`) with constant-time comparison (`MessageDigest.isEqual`). Fails closed (`401 Unauthorized`) when `CHAPA_SANDBOX=false` and the secret or signature is missing/invalid.
   - **Always calls Chapa's Verify endpoint** (`GET {CHAPA_BASE_URL}/transaction/verify/{tx_ref}`) after signature verification in live mode, and compares `tx_ref`, `currency` (`ETB`), and `amount` (`gross_amount`) before marking `PAID`.
   - Stores Chapa's reported `charge` (`gateway_fee_amount`) and `ref_id` (`gateway_reference`) on `payments` (Flyway `V16__chapa_gateway_fee.sql`).
   - Idempotent via `webhook_events` unique `(gateway, payload_hash)` constraint + `PaymentStateMachine`; returns HTTP `200` for handled and duplicate events.
3. **Browser Return URL & Polling**:
   - `ParentPaymentResultPage` and `SubscriptionPaymentResultPage` never trust browser return query parameters for payment status; both poll backend status (`GET /api/payments/status/{txRef}` / `GET /api/admin/subscription/payment/status/{txRef}`), which triggers server-side Chapa verify when `PENDING` in live mode.
4. **Pending Chapa Reconciliation**:
   - `ReconciliationService.reconcilePendingChapaPayments()` runs every 10 minutes (via `ScheduledTasks`) to verify `PENDING` Chapa payments older than `CHAPA_RECONCILE_MIN_AGE_MINUTES` (default `15` minutes).
5. **Fee Bearer & Settlement**:
   - **Parent bears commission (`ADDED_TO_PARENT`)**: Convenience fee is computed from school `SchoolFeeSettings` or `CHAPA_DEFAULT_FEE_PERCENT` / `CHAPA_DEFAULT_FEE_FLAT` config (never hardcoded) and added on top of tuition principal.
   - **Single platform Chapa merchant account**: `subaccounts` is omitted from initialize requests; funds settle to SchoolPay's Chapa balance.
6. **Production Startup Validation & Secret Scrubbing**:
   - `ProductionConfigValidator` fails startup in `prod` if `CHAPA_SANDBOX=true` or if `CHAPA_ENABLED=true` with missing/placeholder `CHAPA_SECRET_KEY` or `CHAPA_WEBHOOK_SECRET`.
   - `SentryEventScrubber` and `LogMasker` redact `CHASECK_*` / `CHAPUBK_*` keys and `x-chapa-signature` headers.
