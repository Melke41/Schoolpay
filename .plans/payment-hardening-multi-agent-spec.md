# Payment Infrastructure Hardening & Multi-Agent Engineering Spec

**Document:** `/home/melkamu/Projects/Schoolpay/.plans/payment-hardening-multi-agent-spec.md`  
**Date:** November 29, 2026  
**Status:** Approved & Ready for Execution  

---

## 1. Executive Summary & Objective

The SchoolPay payment subsystem processes high-value student tuition, sibling discounts, late fees, and platform commissions across tens of thousands of students and 30+ schools. While the architecture contains sophisticated financial controls (pessimistic row locking, HMAC-SHA256 signature verification, ledger non-retroactivity, and idempotent webhook leases), critical vulnerabilities and scalability bottlenecks were discovered during codebase inspection:

1. **State Machine Lock Bypass:** `PaymentStateMachine.transition()` acquires a pessimistic lock (`activePayment`) but mutates and persists the detached/stale `payment` parameter.
2. **Missing Transactional Boundary:** `PaymentService.recordCashPayment()` lacks `@Transactional`, risking orphaned pending payments if transitions or ledger applications fail.
3. **In-Memory Summary Aggregation:** `PaymentService.getMonthlyPaymentSummary()` loads the entire historical payment ledger for a school into JVM memory and filters it with streams.
4. **Missing Circuit Breakers on Gateway Calls:** `ChapaGatewayAdapter` does not use `ExternalCallGuard` to protect against gateway latency spikes or cascading connection pool exhaustion.
5. **Divergent Direct Payment Paths:** `TelebirrPaymentService` and `CbePaymentService` bypass `PaymentGatewayAdapter`, `GatewayRegistry`, and the unified `PaymentProcessingService`.
6. **DB Connection Pool Exhaustion in Scheduled Jobs:** `ReconciliationService` and `PendingPaymentExpiryService` wrap bulk gateway HTTP calls in long-lived outer database transactions.

This specification defines the execution plan for a **7-agent engineering team** (1 Lead Engineer/Release Manager + 6 Dedicated Worker Agents) to systematically resolve these 6 issues across isolated git branches and merge them into `main` after verification.

---

## 2. Multi-Agent Team Roster & Roles

```
                              ┌────────────────────────────────────────┐
                              │           Agent 0 (Lead)               │
                              │  Lead Engineer & Release Manager       │
                              │  - Branch creation & review            │
                              │  - Full test suite execution           │
                              │  - Fast-forward merge to main          │
                              └──────────────────┬─────────────────────┘
                                                 │
          ┌───────────────┬──────────────────────┼──────────────────────┬────────────────┐
          │               │                      │                      │                │
┌─────────▼──────┐ ┌──────▼─────────┐ ┌──────────▼─────────┐ ┌──────────▼─────────┐ ┌───▼────────────┐
│    Agent 1     │ │    Agent 2     │ │      Agent 3       │ │      Agent 4       │ │   Agent 5      │
│ State Machine  │ │ Cash Integrity │ │ Summary Aggregation│ │ Circuit Breaker    │ │ Gateway Adapters │
│ (fix 1)        │ │ (fix 2)        │ │ (fix 3)            │ │ (fix 4)            │ │ (fix 5)          │
└────────────────┘ └────────────────┘ └────────────────────┘ └────────────────────┘ └────────────────┘
                                                 │
                                      ┌──────────▼─────────┐
                                      │      Agent 6       │
                                      │ Batch Tx Decoupling│
                                      │ (fix 6)            │
                                      └────────────────────┘
```

| Agent | Designation | Assigned Branch | Scope of Ownership |
|---|---|---|---|
| **Agent 0** | **Lead Engineer & Release Manager** | `main` | Orchestration, sequential branch dispatch, code review, running `mvn clean test`, merging approved worker branches into `main`. |
| **Agent 1** | **Payment State Machine Engineer** | `fix/payment-state-lock` | Mutate and save `activePayment` under pessimistic row lock in `PaymentStateMachine.java`, add regression tests for concurrent transitions. |
| **Agent 2** | **Cash Integrity Engineer** | `fix/cash-payment-transactional` | Annotate `PaymentService.recordCashPayment` with `@Transactional(rollbackFor = Exception.class)`, guarantee atomic charge creation, payment record, ledger update, and notifications. |
| **Agent 3** | **Financial Query Optimization Engineer** | `fix/payment-summary-aggregation` | Replace in-memory stream filtering in `PaymentService.getMonthlyPaymentSummary()` with optimized SQL aggregation query in `PaymentRepository`. |
| **Agent 4** | **Gateway Resilience & Circuit Breaker Engineer** | `fix/external-call-guard-circuit-breaker` | Integrate `ExternalCallGuard` into `ChapaGatewayAdapter` with per-gateway breakers (`CHAPA`, `TELEBIRR`, `CBE`), jittered backoff, and unit tests. |
| **Agent 5** | **Payment Rails Unification Engineer** | `fix/telebirr-cbe-adapter-unification` | Refactor `TelebirrPaymentService` and `CbePaymentService` into standard `PaymentGatewayAdapter` implementations registered with `GatewayRegistry`, using unified `PaymentProcessingService`. |
| **Agent 6** | **Batch Scheduling & Transaction Decoupling Engineer** | `fix/reconciliation-expiry-tx-decoupling` | Remove class-level `@Transactional` from `ReconciliationService` and `PendingPaymentExpiryService`, decoupling external HTTP calls from DB connections using per-payment `TransactionTemplate` with `REQUIRES_NEW`. |

---

## 3. Git Branching & Merging Protocol

1. **Base Branch:** `main`.
2. **Execution Strategy:** **Sequential Pipeling**.
   - Worker branches will be created sequentially from the freshly updated `main` branch.
   - This eliminates merge conflicts across shared files (`PaymentStateMachine.java`, `PaymentService.java`, `ReconciliationService.java`).
3. **Quality & Release Gates (Lead Engineer):**
   - Before merging any branch:
     1. Code review against the technical specification.
     2. Run `mvn test -Dtest=<TargetedTest>` for immediate feedback.
     3. Run full backend regression test suite: `mvn clean test`.
     4. Ensure 0 test failures, 0 regressions in fee calculation or state machine logic.
     5. Fast-forward or merge commit to `main`.

---

## 4. Detailed Technical Specifications

### Fix 1: State Machine Pessimistic Row Lock Hardening
* **File:** `backend/src/main/java/com/schoolpay/service/PaymentStateMachine.java`
* **Issue:** `activePayment = paymentRepository.findByIdWithLock(payment.getId()).orElse(payment);` acquires a lock and verifies `currentStatus` on `activePayment`. However, the method modifies `payment.setStatus(toStatusStr)` and saves `paymentRepository.save(payment)`.
* **Fix Requirements:**
  - Update all mutations (`setStatus`, `setPaidAt`, `setCharge`, etc.) to operate directly on `activePayment`.
  - Persist and return `activePayment`:
    ```java
    activePayment.setStatus(toStatusStr);
    if (targetStatus == PaymentStatus.PAID && activePayment.getPaidAt() == null) {
        activePayment.setPaidAt(LocalDateTime.now());
    }
    Payment updatedPayment = paymentRepository.save(activePayment);
    ```
  - Verify `PaymentStateMachineTest.java` and `ConcurrentPaymentConfirmationIT.java`.

---

### Fix 2: Cash Payment Transaction Boundary Atomicity
* **File:** `backend/src/main/java/com/schoolpay/service/PaymentService.java`
* **Issue:** `recordCashPayment()` is not annotated with `@Transactional`. If `paymentStateMachine.transition()` or `chargeService.applyPayment()` throws an exception, an orphaned `PENDING` record remains in `payments`.
* **Fix Requirements:**
  - Add `@Transactional(rollbackFor = Exception.class)` to `recordCashPayment(...)`.
  - Ensure any uncaught exception rolls back the student charge creation/adjustment, payment record, and status history entry.
  - Test rollback behavior with simulated failure during state transition.

---

### Fix 3: SQL Aggregation for Monthly Payment Summary
* **Files:**
  - `backend/src/main/java/com/schoolpay/repository/PaymentRepository.java`
  - `backend/src/main/java/com/schoolpay/service/PaymentService.java`
* **Issue:** `getMonthlyPaymentSummary()` executes `paymentRepository.findBySchoolId(schoolId)` and streams every payment ever created for the school.
* **Fix Requirements:**
  - Add a dedicated aggregation query in `PaymentRepository`:
    ```java
    @Query("SELECT COUNT(p), COALESCE(SUM(p.amount), 0) FROM Payment p " +
           "WHERE p.school.id = :schoolId AND p.month = :month AND p.year = :year AND p.status = 'PAID'")
    List<Object[]> getSchoolMonthlySummary(@Param("schoolId") Long schoolId, @Param("month") Integer month, @Param("year") Integer year);
    ```
  - Refactor `getMonthlyPaymentSummary()` in `PaymentService` to call this aggregation directly.
  - Verify with unit tests that performance is $O(1)$ and memory overhead is eliminated.

---

### Fix 4: ExternalCallGuard Circuit Breaker on Payment Gateway Calls
* **Files:**
  - `backend/src/main/java/com/schoolpay/service/ExternalCallGuard.java`
  - `backend/src/main/java/com/schoolpay/gateway/ChapaGatewayAdapter.java`
* **Issue:** `ChapaGatewayAdapter` executes HTTP requests directly using `RestClient` without wrapping in `ExternalCallGuard`. A gateway outage blocks worker threads for 15+ seconds.
* **Fix Requirements:**
  - Inject `ExternalCallGuard` into `ChapaGatewayAdapter`.
  - Wrap `initiate` and `queryStatus` in `externalCallGuard.execute("CHAPA", () -> ..., maxRetries, backoff)`.
  - Ensure per-gateway circuit breaker isolation (`CHAPA`, `TELEBIRR`, `CBE`).
  - Unit test circuit trip behavior on 5 consecutive gateway timeout/error responses.

---

### Fix 5: Payment Rails Unification (Telebirr & CBE Adapters)
* **Files:**
  - `backend/src/main/java/com/schoolpay/gateway/TelebirrGatewayAdapter.java`
  - `backend/src/main/java/com/schoolpay/gateway/CbeGatewayAdapter.java`
  - `backend/src/main/java/com/schoolpay/gateway/GatewayRegistry.java`
  - `backend/src/main/java/com/schoolpay/service/TelebirrPaymentService.java`
  - `backend/src/main/java/com/schoolpay/service/CbePaymentService.java`
  - `backend/src/main/java/com/schoolpay/controller/PaymentController.java`
* **Issue:** Telebirr and CBE have separate payment services containing duplicate payment creation, discount resolution, and webhook logic that bypasses `PaymentStateMachine`.
* **Fix Requirements:**
  - Convert `TelebirrGatewayAdapter` and `CbeGatewayAdapter` into components implementing `PaymentGatewayAdapter`.
  - Register them with `GatewayRegistry`.
  - Refactor `PaymentController.initiatePayment` to use the unified pipeline (quote, pending payment creation, adapter initiation).
  - Unify webhooks through `PaymentProcessingService.processWebhook("TELEBIRR", ...)` and `processWebhook("CBE", ...)`.

---

### Fix 6: Scheduled Reconciliation & Expiry Transaction Decoupling
* **Files:**
  - `backend/src/main/java/com/schoolpay/service/ReconciliationService.java`
  - `backend/src/main/java/com/schoolpay/service/PendingPaymentExpiryService.java`
* **Issue:** `executeReconciliation()`, `reconcilePendingChapaPayments()`, and `expirePendingPaymentsOlderThan()` have method-level `@Transactional`. During these batch jobs, a database connection is held open across multiple synchronous network calls to external payment gateways, risking HikariCP pool starvation.
* **Fix Requirements:**
  - Remove outer `@Transactional` from the iteration loops.
  - Acquire database advisory lock cleanly without holding a long transaction.
  - Use `TransactionTemplate` with `PROPAGATION_REQUIRES_NEW` to process each payment status update independently:
    ```java
    // Check gateway status outside DB transaction:
    GatewayStatusResult gatewayStatus = adapter.queryStatus(payment.getTxRef());
    // Commit DB state change in an isolated short transaction:
    txTemplate.execute(status -> {
        paymentStateMachine.transition(payment, targetStatus, source, reason);
        return null;
    });
    ```
  - Verify that DB connections are borrowed only for milliseconds per record.

---

## 5. Definition of Done
1. All 6 git branches completed, tested, and reviewed by the Lead Engineer.
2. Full Maven build and test suite passes: `mvn clean test` with 0 failures and 0 errors.
3. All 6 branches merged into `main`.
4. Git commit history on `main` contains clean, well-documented atomic commits for each fix.
