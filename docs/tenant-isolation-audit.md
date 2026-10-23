# Tenant Isolation Security Audit

**System:** SchoolPay Ethiopia SaaS  
**Audit Scope:** Multi-tenant isolation across entities, repositories, services, controllers, async workers, caches, file storage, and role boundaries.  
**Audited Entities:** `students`, `fee_types`, `payments`, `subscriptions`, `notifications`, `reminder_logs`, `audit_logs`, `import_jobs`, `notification_preferences`, `admins`.

---

## 1. Executive Summary

SchoolPay is a multi-tenant platform where private schools in Ethiopia manage student fees, payments, and subscriptions. Because financial and educational records are confidential under Ethiopian commercial and data protection standards, strict tenant boundaries must be maintained.

This audit evaluated all code paths where tenant data is accessed. The primary architectural risk identified was **application-level tenant verification following unscoped database lookups** (e.g., calling `findById(id)` and subsequently checking `student.getSchool().getId().equals(schoolId)`). While `TenantAccessException` was thrown upon mismatch, it previously returned **HTTP 403 Forbidden**, disclosing resource existence to attackers.

---

## 2. Audit Findings & Remediation Matrix

| ID | Category | Location / Component | Vulnerability / Issue Description | Severity | Remediated In Step 4 |
|---|---|---|---|---|---|
| **AUD-01** | Unscoped Lookup | `ReceiptService.generateReceipt` | Queries `paymentRepository.findById(paymentId)` before checking `payment.schoolId`. | **High** | Yes — Switched to `findByIdAndSchoolId` |
| **AUD-02** | Unscoped Lookup | `StudentService.getStudentById`, `updateStudent`, `deactivateStudent`, `reactivateStudent`, `getStudentFeeStatus` | Uses `studentRepository.findById(studentId)` followed by `verifyTenant(...)`. | **High** | Yes — Switched to `findByIdAndSchoolId` |
| **AUD-03** | Unscoped Lookup | `FeeTypeService.deactivateFeeType`, `reactivateFeeType` | Uses `feeTypeRepository.findById(id)` followed by `verifyTenant(...)`. | **High** | Yes — Switched to `findByIdAndSchoolId` |
| **AUD-04** | Unscoped Lookup | `PaymentService.recordCashPayment` | Calls `studentRepository.findById`, `feeTypeRepository.findById`, `adminRepository.findById` without school scoping in SQL. | **High** | Yes — Switched to school-scoped lookups |
| **AUD-05** | Unscoped Lookup | `PaymentService.getPaymentsByStudent` | Calls `studentRepository.findById` and `paymentRepository.findByStudentId` without school filter. | **High** | Yes — Switched to `findByIdAndSchoolId` & `findByStudentIdAndSchoolId` |
| **AUD-06** | Information Leak | `GlobalExceptionHandler` | `TenantAccessException` returned HTTP 403 Forbidden, allowing attackers to probe valid resource IDs across schools. | **Critical** | Yes — Returns HTTP 404 Not Found (fail closed) |
| **AUD-07** | Unscoped Query | `AdminController.getPaymentAuditLog` / `AuditLogService.getResourceHistory` | Calls `auditLogRepository.findByResourceTypeAndResourceId("PAYMENT", paymentId)` without checking school ownership. | **High** | Yes — Scoped with `schoolId` |
| **AUD-08** | Unscoped Lookup | `NotificationCenterService.markAsRead` | Uses `notificationRepository.findById(notificationId)` instead of scoped query. | **Medium** | Yes — Switched to `findByIdAndSchoolId` |
| **AUD-09** | Unscoped Lookup | `SubscriptionInvoiceService.generateInvoice` | Uses `subscriptionRepository.findById(subscriptionId)` when schoolId is present. | **Medium** | Yes — Switched to `findByIdAndSchoolId` |
| **AUD-10** | Global Cache Eviction | `FeeTypeService` | `@CacheEvict(value = "fee-types", allEntries = true)` flushes fee caches for all schools globally. | **Medium** | Yes — Scoped eviction by schoolId |
| **AUD-11** | Global Cache Eviction | `DashboardService` | `@CacheEvict(value = "dashboard-stats", allEntries = true)` flushes all schools' caches. | **Low** | Yes — Added scoped eviction by schoolId |
| **AUD-12** | File Storage Namespacing | `FileStorageService.uploadLogo` | Logos stored in flat bucket root (`school-{schoolId}-{time}`) rather than a folder hierarchy. | **Medium** | Yes — Namespaced to `school-logos/{schoolId}/` |
| **AUD-13** | File Storage Deletion | `FileStorageService.deleteLogo` | Did not validate that the deleted URL belongs to caller's school. | **High** | Yes — Validates path ownership against `schoolId` |
| **AUD-14** | Async Context Loss | `@Async` execution in `ThreadPoolTaskExecutor` | Worker threads do not inherit `TenantContext` or `SecurityContext` without a decorator. | **Medium** | Yes — Added `ContextCopyingTaskDecorator` |
| **AUD-15** | Scheduled Tasks | `ScheduledTasks.checkExpiringSubscriptions`, `generateMonthlyReports` | Iterated schools without setting/clearing `TenantContext` in `try/finally`. | **Medium** | Yes — Wrapped loop bodies in `TenantContext` per school |
| **AUD-16** | Webhook Context | `PaymentProcessingService.processWebhook` | Webhooks lack JWT; tenant wasn't bound to `TenantContext` during execution. | **Medium** | Yes — Binds `TenantContext` from resolved record |
| **AUD-17** | Filter Path Clearance | `RateLimitFilter` & `TenantFilter` | Early 429 short-circuit could potentially leave ThreadLocal uncleaned if reused by pooled thread. | **Medium** | Yes — Added explicit `finally { TenantContext.clear(); }` |
| **AUD-18** | Database-Level Defense | Database Connections | PostgreSQL allowed any query from `postgres` role to read all rows if application developer forgot a `WHERE school_id = ?` condition. | **High** | Yes — Implemented PostgreSQL Row-Level Security (Flyway V5) with fail-closed policies |

---

## 3. Detailed Analysis by Category

### a) `findById` / `getById` / `existsById` / `deleteById` on Tenant Entities
**Finding**: Standard Spring Data JPA `CrudRepository` exposes `findById`, `existsById`, and `deleteById` accepting only entity primary key (`Long id`). Several services queried by `id` alone and then verified tenant ownership in Java code:
```java
// UNSAFE PATTERN:
Student student = studentRepository.findById(id).orElseThrow(...);
if (!student.getSchool().getId().equals(schoolId)) throw new TenantAccessException(...);
```
**Fix**:
Every tenant repository now exposes explicit methods:
- `Optional<T> findByIdAndSchoolId(Long id, Long schoolId);`
- `boolean existsByIdAndSchoolId(Long id, Long schoolId);`
- `void deleteByIdAndSchoolId(Long id, Long schoolId);`
Application services exclusively call these methods. Unscoped methods on tenant repositories are restricted to `@CrossTenantAccess` internal services (e.g., `SuperAdminService`, webhook resolution).

### b) Native / JPQL Queries Missing `school_id`
**Finding**: `PaymentRepository.findByStudentId(Long studentId)` and `AuditLogRepository.findByResourceTypeAndResourceId(...)` selected records without `school_id` in the `WHERE` clause.
**Fix**:
Added `findByStudentIdAndSchoolId(Long studentId, Long schoolId)` and `findByResourceTypeAndResourceIdAndSchoolId(String resourceType, Long resourceId, Long schoolId)`.

### c) Asynchronous & Scheduled Context Propagation
**Finding**:
1. Async workers running `@Async` methods (`AuditLogService.log`, `CsvImportService.processImportAsync`) run on separate threads from the Tomcat HTTP thread.
2. If any async code called `TenantContext.getCurrentSchoolId()`, it would receive `null` or a leaked context from a previous worker task.
**Fix**:
1. All `@Async` methods receive `schoolId` explicitly as a method argument.
2. Configured a `TaskDecorator` (`ContextCopyingTaskDecorator`) on Spring's `ThreadPoolTaskExecutor` that snapshots `TenantContext` and `SecurityContext` from the initiating thread, binds it in the worker thread, and always clears it in `finally`.
3. In `ScheduledTasks`, each school iteration sets `TenantContext.setCurrentSchoolId(school.getId())` inside `try`, and clears it in `finally`.
4. In Webhooks, the tenant ID is resolved from the database via `txRef`, and `TenantContext` is established for the remainder of the webhook execution.

### d) Cache Keys and Eviction Scoping
**Finding**:
`FeeTypeService` used `@CacheEvict(value = "fee-types", allEntries = true)`. When School A added a fee type, School B's fee cache was unnecessarily flushed.
**Fix**:
Replaced global eviction with scoped eviction:
`@Caching(evict = { @CacheEvict(value = "fee-types", key = "#schoolId + '::all'"), @CacheEvict(value = "fee-types", key = "#schoolId + '::active'") })`.

### e) File Storage Namespacing
**Finding**:
Supabase storage paths were stored as flat files `school-{schoolId}-{time}.ext`. Furthermore, `deleteLogo` did not verify that the path belonged to the calling school.
**Fix**:
1. Changed storage paths to `school-logos/{schoolId}/{timestamp}.{ext}`.
2. In `deleteLogo(Long schoolId, String logoUrl)`, validated that the URL/path contains the caller's `schoolId` folder or prefix.

### f) Controller Parameter Binding
**Finding**:
Audited all controllers (`AdminController`, `ParentController`, `SubscriptionController`, `SuperAdminController`).
- In `AdminController`, all endpoints obtain `schoolId` from `SecurityUtil.getCurrentSchoolId()` (derived from JWT claims). No parameter named `schoolId` is accepted from client request bodies, query params, or path variables.
- In `ParentController`, all endpoints obtain `parentId` from `SecurityUtil.getCurrentParentId()` (derived from JWT claims).
- In `SuperAdminController`, endpoints managing schools accept `schoolId` legitimately (audited and annotated with `@CrossTenantAccess`).

---

## 4. Verification & Defense-in-Depth

The three-layer defense-in-depth model ensures tenant isolation:
1. **Layer 1: Application-Level Scoping**: Every tenant SQL query includes `school_id = :schoolId`.
2. **Layer 2: Build-Time Enforcement (ArchUnit)**: Automated architecture rules fail the Maven build if an unscoped repository query is added outside approved packages.
3. **Layer 3: Database Row-Level Security (RLS)**: PostgreSQL native RLS policies ensure that even if application logic fails, the database role cannot read or modify another school's rows.
