# SchoolPay Codebase Audit Report

**Date:** October 2026  
**Auditor:** AntiGravity Security & Architecture Assessment  
**Repository:** `SchoolPay`  
**Classification:** Internal Security & Architectural Review  

---

## Executive Summary

A comprehensive architectural, security, and quality audit was conducted on the SchoolPay codebase covering backend services, multi-tenant isolation, public endpoints, concurrency guarantees, Spring framework usage, subscription mechanics, authentication flows, CORS/cookie configuration, notification architecture, test suite coverage, and configuration management.

The codebase implements a substantial feature set for multi-tenant school fee administration and payment integrations (Telebirr, CBE Birr). However, critical vulnerabilities and architectural flaws were identified that represent immediate risks in production environments. Most notably:
1. **Plaintext Production Credentials**: Live Supabase database credentials and pooler strings are checked into tracked configuration (`application.properties`).
2. **Unauthenticated Admin Webhook**: A public, unauthenticated endpoint (`/api/admin/subscription/payment/webhook`) permits arbitrary school subscription activation without signature or payload validation.
3. **Missing Webhook Signatures**: Payment webhooks (Telebirr, CBE Birr) lack cryptographic signature verification and amount validation.
4. **Account Takeover in Parent Registration**: Parents register without phone verification (OTP), and registration automatically links any matching student records to the claimant.
5. **Permissive CORS Wildcard**: `CorsConfig` allows any origin under `https://*.vercel.app` with `allowCredentials=true`.
6. **Perpetual Free Trial Bypass**: Expired `TRIAL` schools bypass subscription gating permanently due to an unconditional early return.
7. **Dangerous Production DDL**: `spring.jpa.hibernate.ddl-auto=update` is active in production.
8. **ThreadLocal Loss in Asynchronous Execution**: `TenantContext` and `SecurityContext` do not propagate to background threads, while `@Async` convenience methods in `AuditLogService` are bypassed due to Spring proxy self-invocation.

---

## Severity Rating Methodology

- **CRITICAL**: Immediate risk of data breach, unauthorized access, privilege escalation, or financial loss with minimal attacker effort.
- **HIGH**: Significant security or architectural flaw that breaks tenant isolation, enables denial of service, compromises data integrity, or leaves core flows unprotected.
- **MEDIUM**: Flaws in security controls, business logic inconsistencies, information leaks, or reliability hazards under concurrent or specific operational scenarios.
- **LOW**: Minor misconfigurations, unused properties, cosmetic documentation mismatches, or test gaps with low exploitability.

---

## Section 1: Tenant Isolation

### 1.1 Repository Methods and `@Query` Touching School-Scoped Entities Without School Filter

Entities defined with school scope (`school_id` foreign key) include:
- `Student` (`school_id`, nullable=false)
- `FeeType` (`school_id`, nullable=false)
- `Payment` (`school_id`, nullable=false)
- `Admin` (`school_id`, nullable=true for SUPER_ADMIN)
- `AuditLog` (`school_id`, nullable=true)
- `ImportJob` (`school_id`, nullable=false)
- `Notification` (`school_id`, nullable=true for system-wide)
- `ReminderLog` (`school_id`, nullable=true)
- `Subscription` (`school_id`, nullable=true)

#### Detailed Repository Audit

| Repository | Method / Query | File & Line | Tenant Filter Status & Impact | Severity |
| :--- | :--- | :--- | :--- | :--- |
| `StudentRepository` | `List<Student> findByParentPhone(String parentPhone)` | [StudentRepository.java:19](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/StudentRepository.java#L19) | **NO school filter**. Returns students across all schools. Used by `ParentAuthService:81` to link children across different schools. | HIGH |
| `StudentRepository` | `List<Student> findByParentId(Long parentId)` | [StudentRepository.java:20](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/StudentRepository.java#L20) | **NO school filter**. Returns students across different schools for a parent. | MEDIUM |
| `StudentRepository` | `List<Student> findByParentIdAndIsActiveTrue(Long parentId)` | [StudentRepository.java:21](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/StudentRepository.java#L21) | **NO school filter**. Returns active students across schools. | MEDIUM |
| `StudentRepository` | `Long countByIsActiveTrue()` | [StudentRepository.java:24](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/StudentRepository.java#L24) | **NO school filter**. System-wide active student count. | LOW |
| `StudentRepository` | `Optional<Student> findById(Long id)` *(inherited)* | [StudentRepository.java:15](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/StudentRepository.java#L15) | **NO school filter**. Used in `StudentService:175,182`, `PaymentService:85`, `NotificationService:402`. Must rely on manual `verifyTenant()` in service layer. | HIGH |
| `FeeTypeRepository` | `Optional<FeeType> findById(Long id)` *(inherited)* | [FeeTypeRepository.java:10](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/FeeTypeRepository.java#L10) | **NO school filter**. Used in `PaymentService:92`, `FeeTypeService:86,99`, `TelebirrPaymentService:68`, `CbePaymentService:65`. Manual checks required. | MEDIUM |
| `PaymentRepository` | `List<Payment> findByStudentId(Long studentId)` | [PaymentRepository.java:19](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/PaymentRepository.java#L19) | **NO school filter**. Queries payments by student without verifying caller school context. | HIGH |
| `PaymentRepository` | `List<Payment> findByStudentIdAndMonthAndYear(...)` | [PaymentRepository.java:21](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/PaymentRepository.java#L21) | **NO school filter**. Used in `NotificationService:267,421` without scoping to school. | MEDIUM |
| `PaymentRepository` | `Optional<Payment> findByTxRef(String txRef)` | [PaymentRepository.java:22](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/PaymentRepository.java#L22) | **NO school filter**. Global lookup by transaction reference. Used in webhooks (`TelebirrPaymentService:160`, `CbePaymentService:157`). Safe if `txRef` is unguessable, but allows global state mutation. | MEDIUM |
| `PaymentRepository` | `boolean existsByStudentIdAndFeeTypeIdAndMonthAndYear(...)` | [PaymentRepository.java:23](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/PaymentRepository.java#L23) | **NO school filter**. Queries duplicate payments without tenant scoping. | LOW |
| `PaymentRepository` | `boolean existsByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(...)` | [PaymentRepository.java:24](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/PaymentRepository.java#L24) | **NO school filter**. Used in `PaymentService:103`, `TelebirrPaymentService:80`, `CbePaymentService:77`. | LOW |
| `PaymentRepository` | `List<Payment> findByYear(Integer year)` | [PaymentRepository.java:26](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/PaymentRepository.java#L26) | **NO school filter**. Returns all payments in the database across all schools for a year. | HIGH |
| `PaymentRepository` | `List<Payment> findByMonthAndYear(Integer month, Integer year)` | [PaymentRepository.java:27](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/PaymentRepository.java#L27) | **NO school filter**. Returns all payments system-wide for a month/year. | HIGH |
| `PaymentRepository` | `Optional<Payment> findFirstByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(...)` | [PaymentRepository.java:28](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/PaymentRepository.java#L28) | **NO school filter**. Queries pending payments. | LOW |
| `PaymentRepository` | `@Query("SELECT COUNT(p) ... WHERE (:schoolId IS NULL OR p.school.id = :schoolId) ...")` | [PaymentRepository.java:30-34](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/PaymentRepository.java#L30-L34) | **Allows NULL school filter**. When `schoolId` is null (as called in `HealthController:81`), counts payments across all schools. | LOW |
| `PaymentRepository` | `Page<Payment> findByStudentIdOrderByPaidAtDesc(Long studentId, Pageable pageable)` | [PaymentRepository.java:46](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/PaymentRepository.java#L46) | **NO school filter**. Paginated payment history by student. | MEDIUM |
| `PaymentRepository` | `@Query("SELECT p FROM Payment p WHERE p.student.id IN :studentIds AND p.status = 'PAID' ORDER BY p.paidAt DESC")` | [PaymentRepository.java:50-56](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/PaymentRepository.java#L50-L56) | **NO school filter**. Cross-school parent payment history query. | LOW |
| `PaymentRepository` | `@Query("SELECT p.month ... FROM Payment p WHERE p.year = :year AND p.status = 'PAID' ...")` | [PaymentRepository.java:169-178](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/PaymentRepository.java#L169-L178) | **NO school filter**. System-wide monthly total aggregation for SuperAdmin. | LOW |
| `PaymentRepository` | `Optional<Payment> findById(Long id)` *(inherited)* | [PaymentRepository.java:17](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/PaymentRepository.java#L17) | **NO school filter**. Used in `ReceiptService:41,133`. | MEDIUM |
| `AdminRepository` | `Optional<Admin> findByPhone(String phone)` | [AdminRepository.java:12](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/AdminRepository.java#L12) | **NO school filter**. Admin login by phone number. | LOW |
| `AdminRepository` | `boolean existsByPhone(String phone)` | [AdminRepository.java:13](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/AdminRepository.java#L13) | **NO school filter**. Phone collision check across all admins. | LOW |
| `AdminRepository` | `Optional<Admin> findByPhoneAndIsActiveTrue(String phone)` | [AdminRepository.java:15](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/AdminRepository.java#L15) | **NO school filter**. Active admin lookup. | LOW |
| `AdminRepository` | `Optional<Admin> findById(Long id)` *(inherited)* | [AdminRepository.java:11](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/AdminRepository.java#L11) | **NO school filter**. Used in `AdminService:67,82,106`, `PaymentService:112`. | MEDIUM |
| `AuditLogRepository` | `List<AuditLog> findByActorPhoneOrderByLoggedAtDesc(String phone)` | [AuditLogRepository.java:21](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/AuditLogRepository.java#L21) | **NO school filter**. Audit logs by phone across all schools. | MEDIUM |
| `AuditLogRepository` | `List<AuditLog> findByResourceTypeAndResourceId(String resourceType, Long resourceId)` | [AuditLogRepository.java:23](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/AuditLogRepository.java#L23) | **NO school filter**. Used by `AdminController:504` via `AuditLogService:200`. Exposes dispute history of ANY payment ID across schools! | **HIGH** |
| `AuditLogRepository` | `List<AuditLog> findTop100ByOrderByLoggedAtDesc()` | [AuditLogRepository.java:25](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/AuditLogRepository.java#L25) | **NO school filter**. Global recent audit logs. | LOW |
| `AuditLogRepository` | `Page<AuditLog> findAllByOrderByLoggedAtDesc(Pageable pageable)` | [AuditLogRepository.java:41](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/AuditLogRepository.java#L41) | **NO school filter**. SuperAdmin audit logs page. | LOW |
| `SubscriptionRepository` | `List<Subscription> findByStatus(String status)` | [SubscriptionRepository.java:20](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/SubscriptionRepository.java#L20) | **NO school filter**. Global subscriptions by status. | LOW |
| `SubscriptionRepository` | `List<Subscription> findByStatusAndDueDateBefore(...)` | [SubscriptionRepository.java:22](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/SubscriptionRepository.java#L22) | **NO school filter**. Used in `SubscriptionService:275` for batch overdue processing. | LOW |
| `SubscriptionRepository` | `@Query("SELECT s FROM Subscription s WHERE s.id IN ... GROUP BY s2.school.id)")` | [SubscriptionRepository.java:26-29](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/SubscriptionRepository.java#L26-L29) | **NO school filter**. Returns latest subscription for every school. | LOW |
| `SubscriptionRepository` | `List<Subscription> findAllByOrderByBillingYearDescBillingMonthDescCreatedAtDesc()` | [SubscriptionRepository.java:33](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/SubscriptionRepository.java#L33) | **NO school filter**. SuperAdmin subscription overview. | LOW |
| `SubscriptionRepository` | `Optional<Subscription> findBySubscriptionTxRef(String txRef)` | [SubscriptionRepository.java:35](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/SubscriptionRepository.java#L35) | **NO school filter**. Webhook lookup by txRef (`SubscriptionPaymentService:108`). | MEDIUM |
| `SubscriptionRepository` | `Optional<Subscription> findByNotesContaining(String txRef)` | [SubscriptionRepository.java:37](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/SubscriptionRepository.java#L37) | **NO school filter**. Fallback notes lookup (`SubscriptionPaymentService:110`). | MEDIUM |
| `SubscriptionRepository` | `List<Subscription> findByBillingYear(Integer year)` | [SubscriptionRepository.java:39](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/SubscriptionRepository.java#L39) | **NO school filter**. Yearly revenue aggregation for SuperAdmin. | LOW |
| `NotificationRepository` | `Optional<Notification> findById(Long id)` *(inherited)* | [NotificationRepository.java:10](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/NotificationRepository.java#L10) | **NO school filter**. Used in `NotificationCenterService:137`. The service manually verifies `n.getSchool().getId()`. | MEDIUM |

---

### 1.2 Controller Endpoints and SchoolId Provenance

A complete inventory of all controller endpoints in the application and the provenance of `schoolId`:

#### `AdminController` (`/api/admin`)
- Pre-authorized: `@PreAuthorize("hasAnyRole('SCHOOL_ADMIN','SUPER_ADMIN')")`

| HTTP Method | Route | `schoolId` Source | Validation / Checks | File:Line |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/admin/students` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `securityUtil.checkSchoolSubscription(schoolId)` | [AdminController.java:73-78](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L73-L78) |
| `GET` | `/api/admin/students` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Paginated query scoped to `schoolId` | [AdminController.java:81-101](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L81-L101) |
| `GET` | `/api/admin/students/active` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [AdminController.java:104-108](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L104-L108) |
| `GET` | `/api/admin/students/{id}` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `verifyTenant(student, schoolId)` | [AdminController.java:110-115](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L110-L115) |
| `GET` | `/api/admin/students/{studentId}/fee-status` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `verifyTenant(student, schoolId)` | [AdminController.java:117-122](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L117-L122) |
| `PUT` | `/api/admin/students/{id}` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `verifyTenant(student, schoolId)` | [AdminController.java:124-131](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L124-L131) |
| `PUT` | `/api/admin/students/{id}/deactivate` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `verifyTenant(student, schoolId)` | [AdminController.java:133-138](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L133-L138) |
| `PUT` | `/api/admin/students/{id}/reactivate` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `verifyTenant(student, schoolId)` | [AdminController.java:140-145](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L140-L145) |
| `POST` | `/api/admin/students/import` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `securityUtil.checkSchoolSubscription(schoolId)` | [AdminController.java:150-165](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L150-L165) |
| `GET` | `/api/admin/students/import/status/{jobId}` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `importJobRepository.findByIdAndSchoolId(jobId, schoolId)` | [AdminController.java:169-179](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L169-L179) |
| `GET` | `/api/admin/students/import/history` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [AdminController.java:183-192](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L183-L192) |
| `GET` | `/api/admin/students/import/template` | None (Static CSV file) | Public static content | [AdminController.java:196-218](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L196-L218) |
| `POST` | `/api/admin/fees` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `securityUtil.checkSchoolSubscription(schoolId)` | [AdminController.java:221-227](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L221-L227) |
| `GET` | `/api/admin/fees` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [AdminController.java:229-234](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L229-L234) |
| `GET` | `/api/admin/fees/active` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [AdminController.java:236-241](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L236-L241) |
| `PUT` | `/api/admin/fees/{id}/deactivate` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `feeType.getSchool().getId().equals(schoolId)` | [AdminController.java:243-248](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L243-L248) |
| `PUT` | `/api/admin/fees/{id}/reactivate` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `feeType.getSchool().getId().equals(schoolId)` | [AdminController.java:250-255](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L250-L255) |
| `POST` | `/api/admin/payments/cash` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `securityUtil.checkSchoolSubscription(schoolId)`; verified student & fee | [AdminController.java:258-265](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L258-L265) |
| `GET` | `/api/admin/payments` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [AdminController.java:268-290](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L268-L290) |
| `GET` | `/api/admin/payments/student/{studentId}` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `student.getSchool().getId().equals(schoolId)` | [AdminController.java:291-296](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L291-L296) |
| `GET` | `/api/admin/payments/summary` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [AdminController.java:298-305](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L298-L305) |
| `GET` | `/api/admin/payments/{paymentId}/receipt` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `payment.getSchool().getId().equals(schoolId)` | [AdminController.java:307-318](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L307-L318) |
| `GET` | `/api/admin/reports/monthly` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [AdminController.java:320-337](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L320-L337) |
| `GET` | `/api/admin/dashboard/stats`, `/dashboard` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [AdminController.java:340-345](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L340-L345) |
| `POST` | `/api/admin/reminders/bulk` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [AdminController.java:348-355](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L348-L355) |
| `POST` | `/api/admin/reminders/student/{studentId}` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `student.getSchool().getId().equals(schoolId)` | [AdminController.java:357-363](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L357-L363) |
| `GET` | `/api/admin/subscription/current` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [AdminController.java:366-374](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L366-L374) |
| `GET` | `/api/admin/trial/status` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [AdminController.java:377-383](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L377-L383) |
| `GET` | `/api/admin/analytics` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [AdminController.java:388-395](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L388-L395) |
| `GET` | `/api/admin/reports/annual` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [AdminController.java:398-414](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L398-L414) |
| `GET` | `/api/admin/reports/student/{studentId}` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `student.getSchool().getId().equals(schoolId)` | [AdminController.java:417-432](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L417-L432) |
| `GET` | `/api/admin/reports/outstanding` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [AdminController.java:435-454](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L435-L454) |
| `GET` | `/api/admin/reports/fee-summary` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [AdminController.java:457-476](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L457-L476) |
| `GET` | `/api/admin/audit-logs` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [AdminController.java:480-497](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L480-L497) |
| `GET` | `/api/admin/audit-logs/payment/{paymentId}` | **MISSING** | **CRITICAL VULNERABILITY**: Does NOT use `schoolId`. Calls `auditLogService.getResourceHistory("PAYMENT", paymentId)` without checking if `paymentId` belongs to `schoolId`. | [AdminController.java:501-506](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L501-L506) |
| `GET` | `/api/admin/branding` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [AdminController.java:510-515](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L510-L515) |
| `PUT` | `/api/admin/branding` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `securityUtil.checkSchoolSubscription(schoolId)` | [AdminController.java:519-527](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L519-L527) |
| `POST` | `/api/admin/branding/logo` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `securityUtil.checkSchoolSubscription(schoolId)` | [AdminController.java:531-539](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L531-L539) |
| `DELETE` | `/api/admin/branding/logo` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `securityUtil.checkSchoolSubscription(schoolId)` | [AdminController.java:543-550](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AdminController.java#L543-L550) |

#### `AuthController` (`/api/auth`)
| HTTP Method | Route | `schoolId` Source | Validation / Checks | File:Line |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Fetched from `admin.getSchool().getId()` | User phone & password verified via BCrypt | [AuthController.java:59-77](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AuthController.java#L59-L77) |
| `POST` | `/api/auth/parent-login` | Not school-scoped (`0L` in JWT) | Parent phone & 4-digit PIN | [AuthController.java:79-95](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AuthController.java#L79-L95) |
| `POST` | `/api/auth/parent-register` | Not school-scoped (`0L` in JWT) | Phone & PIN. Links students by matching phone! | [AuthController.java:97-114](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AuthController.java#L97-L114) |
| `POST` | `/api/auth/refresh` | Extracted from stored `RefreshToken.schoolId` | Validates refresh token from cookie/body | [AuthController.java:116-155](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AuthController.java#L116-L155) |
| `POST` | `/api/auth/logout` | Extracted from stored `RefreshToken` | Validates & revokes refresh token | [AuthController.java:157-191](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/AuthController.java#L157-L191) |

#### `NotificationController` (`/api/admin/notifications`)
- Pre-authorized: `@PreAuthorize("hasAnyRole('SCHOOL_ADMIN','SUPER_ADMIN')")`
| HTTP Method | Route | `schoolId` Source | Validation / Checks | File:Line |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/admin/notifications` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [NotificationController.java:23-28](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/NotificationController.java#L23-L28) |
| `GET` | `/api/admin/notifications/unread-count` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [NotificationController.java:30-35](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/NotificationController.java#L30-L35) |
| `PUT` | `/api/admin/notifications/mark-all-read` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [NotificationController.java:37-42](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/NotificationController.java#L37-L42) |
| `PUT` | `/api/admin/notifications/{id}/read` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `n.getSchool().getId().equals(schoolId)` | [NotificationController.java:44-49](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/NotificationController.java#L44-L49) |

#### `ParentController` (`/api/parent`)
- Secured in SecurityConfig: `PARENT`, `ROLE_PARENT`, `SUPER_ADMIN`
| HTTP Method | Route | `schoolId` Source | Validation / Checks | File:Line |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/parent/dashboard` | Derived from parent's children | Verified via `parentId = securityUtil.getCurrentParentId()` | [ParentController.java:25-30](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/ParentController.java#L25-L30) |
| `GET` | `/api/parent/students/{studentId}/fee-status` | Student entity | `student.getParent().getId().equals(parentId)` | [ParentController.java:32-37](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/ParentController.java#L32-L37) |
| `GET` | `/api/parent/students/{studentId}/payments` | Student entity | `student.getParent().getId().equals(parentId)` | [ParentController.java:39-44](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/ParentController.java#L39-L44) |
| `GET` | `/api/parent/profile` | N/A (parent-scoped) | `parentId = securityUtil.getCurrentParentId()` | [ParentController.java:46-51](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/ParentController.java#L46-L51) |
| `PUT` | `/api/parent/profile/name` | N/A (parent-scoped) | `parentId = securityUtil.getCurrentParentId()` | [ParentController.java:53-58](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/ParentController.java#L53-L58) |
| `PUT` | `/api/parent/profile/pin` | N/A (parent-scoped) | `parentId = securityUtil.getCurrentParentId()` | [ParentController.java:60-65](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/ParentController.java#L60-L65) |
| `GET` | `/api/parent/payments/history` | N/A (parent-scoped) | Scoped to parent's children | [ParentController.java:67-84](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/ParentController.java#L67-L84) |
| `GET` | `/api/parent/payments` | N/A (parent-scoped) | Scoped to parent's children | [ParentController.java:86-91](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/ParentController.java#L86-L91) |
| `GET` | `/api/parent/payments/yearly-summary` | N/A (parent-scoped) | Scoped to parent's children | [ParentController.java:93-98](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/ParentController.java#L93-L98) |
| `GET` | `/api/parent/payments/search` | N/A (parent-scoped) | Scoped to parent's children | [ParentController.java:100-105](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/ParentController.java#L100-L105) |
| `GET` | `/api/parent/payments/{paymentId}/details` | Inferred from Payment | `payment.getStudent().getParent().getId().equals(parentId)` | [ParentController.java:107-112](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/ParentController.java#L107-L112) |
| `GET` | `/api/parent/payments/{paymentId}/receipt` | Inferred from Payment | `payment.getStudent().getParent().getId().equals(parentId)` | [ParentController.java:114-122](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/ParentController.java#L114-L122) |

#### `PaymentController` (`/api/payments`)
| HTTP Method | Route | `schoolId` Source | Validation / Checks | File:Line |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/payments/initiate` | Inferred from Student entity | `student.getParent().getId().equals(parentId)` and `feeType.getSchool().getId().equals(student.getSchool().getId())` | [PaymentController.java:29-45](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/PaymentController.java#L29-L45) |
| `GET` | `/api/payments/status/{txRef}` | Inferred from Payment entity | `payment.getStudent().getParent().getId().equals(parentId)` | [PaymentController.java:47-53](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/PaymentController.java#L47-L53) |
| `POST` | `/api/payments/webhook/telebirr` | Inferred from Payment via `txRef` | **NONE (permitAll)** | [PaymentController.java:55-59](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/PaymentController.java#L55-L59) |
| `POST` | `/api/payments/webhook/cbe` | Inferred from Payment via `txRef` | **NONE (permitAll)** | [PaymentController.java:61-65](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/PaymentController.java#L61-L65) |
| `POST` | `/api/payments/sandbox/confirm/{txRef}` | Inferred from Payment via `txRef` | Gated only by boolean flag `isSandboxMode()` | [PaymentController.java:67-84](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/PaymentController.java#L67-L84) |
| `POST` | `/api/payments/sandbox/confirm/cbe/{txRef}` | Inferred from Payment via `txRef` | Gated only by boolean flag `isCbeSandboxMode()` | [PaymentController.java:86-103](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/PaymentController.java#L86-L103) |

#### `SubscriptionPaymentController` (`/api/admin/subscription`)
| HTTP Method | Route | `schoolId` Source | Validation / Checks | File:Line |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/admin/subscription/pay` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `subscription.getSchool().getId().equals(schoolId)` | [SubscriptionPaymentController.java:35-42](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SubscriptionPaymentController.java#L35-L42) |
| `GET` | `/api/admin/subscription/payment/status/{txRef}` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [SubscriptionPaymentController.java:44-51](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SubscriptionPaymentController.java#L44-L51) |
| `POST` | `/api/admin/subscription/payment/webhook` | Inferred from Subscription via `txRef` | **NONE (permitAll)** | [SubscriptionPaymentController.java:53-62](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SubscriptionPaymentController.java#L53-L62) |
| `POST` | `/api/admin/subscription/payment/sandbox/confirm/{txRef}` | Inferred from Subscription via `txRef` | Gated only by `isSandboxMode()` | [SubscriptionPaymentController.java:64-71](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SubscriptionPaymentController.java#L64-L71) |
| `GET` | `/api/admin/subscription/invoice/{subscriptionId}` | `securityUtil.getCurrentSchoolId()` (JWT claim) | `subscription.getSchool().getId().equals(schoolId)` | [SubscriptionPaymentController.java:73-83](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SubscriptionPaymentController.java#L73-L83) |
| `GET` | `/api/admin/subscription/history` | `securityUtil.getCurrentSchoolId()` (JWT claim) | Scoped to `schoolId` | [SubscriptionPaymentController.java:86-92](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SubscriptionPaymentController.java#L86-L92) |

#### `SubscriptionController` (`/api/superadmin/subscriptions`)
- Pre-authorized: `@PreAuthorize("hasRole('SUPER_ADMIN')")`
| HTTP Method | Route | `schoolId` Source | Validation / Checks | File:Line |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/superadmin/subscriptions/summary` | Global | SuperAdmin only | [SubscriptionController.java:32-36](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SubscriptionController.java#L32-L36) |
| `GET` | `/api/superadmin/subscriptions` | Query param (optional) | SuperAdmin only | [SubscriptionController.java:38-45](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SubscriptionController.java#L38-L45) |
| `GET` | `/api/superadmin/subscriptions/school/{schoolId}` | `@PathVariable Long schoolId` | SuperAdmin only | [SubscriptionController.java:47-52](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SubscriptionController.java#L47-L52) |
| `POST` | `/api/superadmin/subscriptions/generate` | Batch across all schools | SuperAdmin only | [SubscriptionController.java:54-76](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SubscriptionController.java#L54-L76) |
| `PUT` | `/api/superadmin/subscriptions/{id}/mark-paid` | Inferred from Subscription ID | SuperAdmin only | [SubscriptionController.java:78-85](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SubscriptionController.java#L78-L85) |
| `PUT` | `/api/superadmin/subscriptions/{id}/mark-overdue` | Inferred from Subscription ID | SuperAdmin only | [SubscriptionController.java:87-92](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SubscriptionController.java#L87-L92) |
| `GET` | `/api/superadmin/subscriptions/overdue` | Global | SuperAdmin only | [SubscriptionController.java:94-98](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SubscriptionController.java#L94-L98) |
| `GET` | `/api/superadmin/subscriptions/analytics/revenue` | Global | SuperAdmin only | [SubscriptionController.java:100-107](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SubscriptionController.java#L100-L107) |
| `GET` | `/api/superadmin/subscriptions/{id}/invoice` | Inferred from Subscription ID | SuperAdmin only (passes `null` schoolId) | [SubscriptionController.java:109-117](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SubscriptionController.java#L109-L117) |

#### `SuperAdminController` (`/api/superadmin`)
- Pre-authorized: `@PreAuthorize("hasRole('SUPER_ADMIN')")`
- Endpoints: Audit logs (`getAllAuditLogs:80-95`), School management (`createSchool:98`, `getSchools:115`, `getRegionalSummary:153`, `getSchoolById:159`, `updateSchoolSubscription:165`, `startTrial:173`), Admin management (`createAdmin:181`, `getAllAdmins:198`, `getAdminsBySchool:204`, `toggleAdminActive:210`), Diagnostics & Reporting (`testSms:219`, `getSystemAnalytics:232`, `getSystemSummary:241`, `getRevenueReport:262`, `getSchoolsPerformanceReport:280`, `getMetrics:302`, `getCacheStats:352`, `clearAllCaches:381`).
- All `schoolId` parameters are explicitly supplied via `@PathVariable` or request DTOs by SuperAdmin callers.

#### `ProfileController` (`/api/profile`)
| HTTP Method | Route | `schoolId` Source | Validation / Checks | File:Line |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/profile` | Inferred from Admin | `adminId = securityUtil.getCurrentAdminId()` | [ProfileController.java:42-46](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/ProfileController.java#L42-L46) |
| `PUT` | `/api/profile/name` | Inferred from Admin | `adminId = securityUtil.getCurrentAdminId()` | [ProfileController.java:48-54](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/ProfileController.java#L48-L54) |
| `PUT` | `/api/profile/password` | Inferred from Admin | `adminId = securityUtil.getCurrentAdminId()` | [ProfileController.java:56-62](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/ProfileController.java#L56-L62) |
| `GET` | `/api/profile/notification-preferences` | Inferred from Admin/Parent | Dispatches by `securityUtil.getCurrentRole()` | [ProfileController.java:64-78](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/ProfileController.java#L64-L78) |
| `PUT` | `/api/profile/notification-preferences` | Inferred from Admin/Parent | Dispatches by `securityUtil.getCurrentRole()` | [ProfileController.java:80-95](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/ProfileController.java#L80-L95) |
| `PUT` | `/api/profile/language` | Parent-scoped | `parentId = securityUtil.getCurrentParentId()` | [ProfileController.java:97-114](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/ProfileController.java#L97-L114) |

#### `SchoolRegistrationController` (`/api`)
| HTTP Method | Route | `schoolId` Source | Validation / Checks | File:Line |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/register/school` | N/A (Creates new registration) | Public. Validates unique school and contact phone. | [SchoolRegistrationController.java:31-37](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SchoolRegistrationController.java#L31-L37) |
| `GET`, `PUT` | `/api/superadmin/registrations/**` | SuperAdmin approval creates `School` | `@PreAuthorize("hasAnyAuthority('SUPER_ADMIN', 'ROLE_SUPER_ADMIN')")` | [SchoolRegistrationController.java:41-88](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SchoolRegistrationController.java#L41-L88) |

#### `ReferenceController` (`/api/reference`) & `HealthController` (`/api`)
- `/api/reference/regions` & `/api/reference/regions/{region}/cities`: Public reference data ([ReferenceController.java:20,31](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/ReferenceController.java#L20-L31)).
- `/api/health`, `/health`: Public health check ([HealthController.java:33-41](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/HealthController.java#L33-L41)).
- `/api/health/detailed`: SuperAdmin detailed check ([HealthController.java:44-93](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/HealthController.java#L44-L93)).

---

## Section 2: Public Surface Analysis

### 2.1 Complete List of `permitAll()` Routes

From `SecurityConfig.java:44-58`:
1. `POST /api/auth/login` ([SecurityConfig.java:44](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/config/SecurityConfig.java#L44))
2. `POST /api/auth/parent-login` ([SecurityConfig.java:44](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/config/SecurityConfig.java#L44))
3. `POST /api/auth/parent-register` ([SecurityConfig.java:44](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/config/SecurityConfig.java#L44))
4. `POST /api/auth/refresh` ([SecurityConfig.java:44](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/config/SecurityConfig.java#L44))
5. `POST /api/register/school` ([SecurityConfig.java:45](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/config/SecurityConfig.java#L45))
6. `/api/reference/**` (ALL methods) ([SecurityConfig.java:46](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/config/SecurityConfig.java#L46))
7. `POST /api/payments/webhook/telebirr` ([SecurityConfig.java:49](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/config/SecurityConfig.java#L49))
8. `POST /api/payments/webhook/cbe` ([SecurityConfig.java:50](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/config/SecurityConfig.java#L50))
9. `POST /api/payments/sandbox/confirm/**` ([SecurityConfig.java:51](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/config/SecurityConfig.java#L51))
10. `POST /api/payments/sandbox/confirm/cbe/**` ([SecurityConfig.java:52](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/config/SecurityConfig.java#L52))
11. `POST /api/admin/subscription/payment/webhook` ([SecurityConfig.java:53](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/config/SecurityConfig.java#L53))
12. `POST /api/admin/subscription/payment/sandbox/confirm/**` ([SecurityConfig.java:54](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/config/SecurityConfig.java#L54))
13. `/actuator/health` ([SecurityConfig.java:55](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/config/SecurityConfig.java#L55))
14. `GET /api/health`, `/health` ([SecurityConfig.java:57](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/config/SecurityConfig.java#L57))

### 2.2 Webhook and Sandbox Route Gating Audit

| Route | Cryptographic Signature Check? | Amount Verification? | Profile / Environment Gating? | Severity | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST /api/payments/webhook/telebirr` | **NO** | **NO** | **NO** (Active in ALL profiles) | **CRITICAL** | [PaymentController.java:56](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/PaymentController.java#L56), [TelebirrPaymentService.java:154-211](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/service/TelebirrPaymentService.java#L154-L211) |
| `POST /api/payments/webhook/cbe` | **NO** | **NO** | **NO** (Active in ALL profiles) | **CRITICAL** | [PaymentController.java:62](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/PaymentController.java#L62), [CbePaymentService.java:151-204](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/service/CbePaymentService.java#L151-L204) |
| `POST /api/admin/subscription/payment/webhook` | **NO** | **NO** | **NO** (Active in ALL profiles) | **CRITICAL** | [SubscriptionPaymentController.java:53-62](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SubscriptionPaymentController.java#L53-L62), [SubscriptionPaymentService.java:105-182](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/service/SubscriptionPaymentService.java#L105-L182) |
| `POST /api/payments/sandbox/confirm/**` | **NO** | **NO** | Property check only (`paymentConfig.isSandboxMode()`); NOT Spring `@Profile({"dev","test"})`. | HIGH | [PaymentController.java:68-84](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/PaymentController.java#L68-L84) |
| `POST /api/payments/sandbox/confirm/cbe/**` | **NO** | **NO** | Property check only (`paymentConfig.isCbeSandboxMode()`); NOT Spring `@Profile`. | HIGH | [PaymentController.java:87-103](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/PaymentController.java#L87-L103) |
| `POST /api/admin/subscription/payment/sandbox/confirm/**` | **NO** | **NO** | Property check only (`paymentConfig.isSandboxMode()`); NOT Spring `@Profile`. | HIGH | [SubscriptionPaymentController.java:64-71](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SubscriptionPaymentController.java#L64-L71) |

> [!CAUTION]
> **Subscription Webhook Exploit**: Anyone on the public internet can send an HTTP POST request to `/api/admin/subscription/payment/webhook?txRef=SPY-1-1-xxxx` or with JSON body `{"txRef": "..."}`. Because it is in `permitAll()`, has no signature verification, and requires no token, anyone can activate any school's subscription for free!

---

## Section 3: Concurrency and Atomicity

### 3.1 Payment Initiate Flow
- **Service**: `TelebirrPaymentService:51-151`, `CbePaymentService:48-148`
- **Transaction Annotation**: Present (`@Transactional`).
- **Atomic Status Change**: **NO**.
  - **Mechanism Used**: Check-then-act.
    ```java
    boolean alreadyPaid = paymentRepository.existsByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(..., "PAID"); // TelebirrPaymentService:80
    Optional<Payment> existingPending = paymentRepository.findFirstByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(..., "PENDING"); // line 88
    // then creates new Payment
    ```
  - **Flaws**:
    1. No unique constraint exists on `(student_id, fee_type_id, payment_month, payment_year, status)` in `Payment.java:9-16`.
    2. No optimistic locking (`@Version`) exists on `Payment.java`.
    3. Under concurrent initiation requests (e.g., rapid double-clicking by parent), two threads execute `findFirst...`, find nothing, generate two different UUID-based `txRef`s, and insert two `PENDING` payment rows.
- **Rating**: HIGH

### 3.2 Webhook Fulfillment Flow
- **Service**: `TelebirrPaymentService:153-211`, `CbePaymentService:150-204`
- **Transaction Annotation**: Present (`@Transactional`).
- **Atomic Status Change**: **NO**.
  - **Mechanism Used**: Non-atomic update.
    ```java
    Optional<Payment> paymentOpt = paymentRepository.findByTxRef(payload.getTxRef()); // line 160
    Payment payment = paymentOpt.get();
    if ("SUCCESS".equalsIgnoreCase(payload.getStatus())) {
        payment.setStatus("PAID");
        payment.setPaidAt(LocalDateTime.now());
        paymentRepository.save(payment);
    ```
  - **Flaws**:
    1. **Missing Status Precondition Check**: `TelebirrPaymentService` and `CbePaymentService` do NOT check `if ("PAID".equals(payment.getStatus())) return;`.
    2. No atomic conditional update (`UPDATE payments SET status = 'PAID' WHERE tx_ref = :txRef AND status != 'PAID'`).
    3. Concurrent or duplicate webhook deliveries (retried by payment gateways) execute the confirmation block multiple times: sending duplicate SMS messages to parents (`notificationService.sendPaymentConfirmation`), creating duplicate in-app notifications (`notificationCenterService.createNotification`), and double-recording revenue in `schoolPayMetrics`.
- **Rating**: HIGH

### 3.3 Cash Payment Recording Flow
- **Service**: `PaymentService:79-150`
- **Transaction Annotation**: **COMPLETELY MISSING**. Neither `PaymentService` nor `recordCashPayment()` is annotated with `@Transactional`.
- **Atomic Status Change**: **NO**.
  - **Mechanism Used**: Check-then-act without transaction isolation.
    ```java
    boolean alreadyPaid = paymentRepository.existsByStudentIdAndFeeTypeIdAndMonthAndYearAndStatus(...); // line 103
    Payment payment = Payment.builder()...status("PAID").build();
    Payment saved = paymentRepository.save(payment); // line 129
    ```
  - **Flaws**:
    1. Absence of `@Transactional` means if downstream operations fail (or during race condition with webhook), partial state persists.
    2. If two school admins record cash simultaneously for the same student/fee/month, or an online payment confirms simultaneously with a cash record, both queries return `alreadyPaid == false` and both rows are committed.
- **Rating**: HIGH

---

## Section 4: Spring Proxy Traps & Asynchronous Context Propagation

### 4.1 Proxy Traps: Same-Class Invocations

#### Finding 1: `AuditLogService` `@Async` Bypass
- **File & Lines**: [AuditLogService.java:32-46, 112-149](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/service/AuditLogService.java#L32-L46)
- **Code**:
  ```java
  @Async // line 32
  public void log(...) { ... }

  public void logPayment(...) {
      log(...); // DIRECT CALL TO this.log(...) -> line 116
  }
  public void logStudentAction(...) {
      log(...); // DIRECT CALL TO this.log(...) -> line 125
  }
  public void logAuthEvent(...) {
      log(...); // DIRECT CALL TO this.log(...) -> line 135
  }
  public void logAdminAction(...) {
      log(...); // DIRECT CALL TO this.log(...) -> line 146
  }
  ```
- **Vulnerability**: Every caller in the application (`StudentService:123`, `AuthController:176`, `SuperAdminController:107,190`, `SubscriptionService:118`) calls the convenience methods (`logStudentAction`, `logAuthEvent`, etc.). These call `this.log(...)` directly on the local object, bypassing the Spring CGLIB proxy.
- **Consequence**: **The `@Async` annotation is entirely ineffective**. All audit logging runs synchronously on the HTTP request thread, blocking client responses while serializing JSON and writing to PostgreSQL.
- **Rating**: HIGH

#### Finding 2: `DashboardService` `@Cacheable` Proxy Trap and Filter Bug
- **File & Lines**: [DashboardService.java:31, 128-131](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/service/DashboardService.java#L31)
- **Code**:
  ```java
  @Cacheable(value = "dashboard-stats", key = "#schoolId") // line 31
  public DashboardStatsResponse getDashboardStats(Long schoolId) { ... }

  @Cacheable(value = "dashboard-stats", key = "#schoolId + '::' + #month + '::' + #year") // line 128
  public DashboardStatsResponse getDashboardStats(Long schoolId, Integer month, Integer year) {
      return getDashboardStats(schoolId); // DIRECT CALL TO this.getDashboardStats(schoolId) -> line 130
  }
  ```
- **Vulnerability**: The overloaded method directly invokes `this.getDashboardStats(schoolId)`. The inner `@Cacheable` proxy is bypassed. More critically, `getDashboardStats(schoolId, month, year)` completely discards the `month` and `year` parameters, returning the current-month statistics.
- **Rating**: MEDIUM

#### Finding 3: `CsvImportService` Proxy Workaround
- **File & Lines**: [CsvImportService.java:57-58, 112-113](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/service/CsvImportService.java#L57-L58)
- **Code**:
  ```java
  @Autowired @Lazy private CsvImportService self;
  // line 112:
  CsvImportService executor = (self != null) ? self : this;
  executor.processImportAsync(job.getId(), rows, schoolId, actorPhone);
  ```
- **Analysis**: The developer recognized the proxy self-invocation trap here and injected `@Lazy CsvImportService self`. If `self` is null (e.g. in unit tests), it falls back to `this`, causing synchronous execution.
- **Rating**: LOW

### 4.2 Async Executor Configuration & Context Propagation

#### Finding 4: Absence of ThreadPoolTaskExecutor Bean
- **Evidence**: `SchoolpayApplication.java:13` enables async with `@EnableAsync`.
- **Vulnerability**: No `TaskExecutor` bean, `ThreadPoolTaskExecutor`, or `AsyncConfigurer` is declared anywhere in `backend/src/main`.
- **Consequence**: Spring Boot defaults to `SimpleAsyncTaskExecutor`, which does not reuse threads, but spawns an unbounded new thread for every `@Async` invocation. Under load (e.g. concurrent CSV imports), this exhausts server OS thread limits.
- **Rating**: HIGH

#### Finding 5: Context Propagation Failure (`TenantContext` & `SecurityContext`)
- **Evidence**:
  - `TenantContext.java:5`: `private static final ThreadLocal<Long> CURRENT_SCHOOL_ID = new ThreadLocal<>();`
  - `TenantFilter.java:21`: Sets schoolId on the HTTP thread and clears it in `finally:26`.
  - Spring Security: Default `SecurityContextHolder.MODE_THREADLOCAL`.
- **Vulnerability**: `ThreadLocal` variables are thread-bound. Neither `TenantContext` nor `SecurityContext` propagates to async threads spawned by `@Async`.
- **Consequence**: In any asynchronous execution (such as `CsvImportService.processImportAsync`), `TenantContext.getCurrentSchoolId()` returns `null`, and `SecurityContextHolder.getContext().getAuthentication()` returns `null`. Any service or repository called in background tasks that depends on `TenantContext` will fail or default to cross-tenant data.
- **Rating**: HIGH

---

## Section 5: Subscription Logic & State Machine

### 5.1 Actual State Machine Model

#### School Subscription Status (`School.subscriptionStatus`)
```
            ┌──────────────────┐
            │   (Registration) │
            └────────┬─────────┘
                     │ (Approved)
                     ▼
            ┌──────────────────┐
            │      TRIAL       │◄─────────────────────────┐
            └────────┬─────────┘                          │
                     │                                    │
                     ├──────────(Paid via Webhook/Admin)──┤
                     │                                    │
                     ▼                                    │ (SuperAdmin
            ┌──────────────────┐                          │  startTrial)
            │      ACTIVE      │                          │
            └────────┬─────────┘                          │
                     │                                    │
                     │ (Subscription Due Date Passes)     │
                     ▼                                    │
            ┌──────────────────┐                          │
            │     INACTIVE     │──────────────────────────┘
            └────────┬─────────┘
                     │ (SuperAdmin manual action)
                     ▼
            ┌──────────────────┐
            │    TERMINATED    │
            └──────────────────┘
```

#### Subscription Record Status (`Subscription.status`)
```
       ┌───────────┐
       │   UNPAID  │ (Generated on 1st of month by cron or manual /generate)
       └─────┬─────┘
             │
             ├─────────────────(Paid via CBE/Telebirr Webhook or SuperAdmin)──► ┌──────────┐
             │                                                                   │   PAID   │
             │ (Due date passes -> ScheduledTasks:76 / checkAndUpdateOverdue)    └──────────┘
             ▼
       ┌───────────┐
       │  OVERDUE  │
       └─────┬─────┘
             │
             └─────────────────(Paid via Webhook or SuperAdmin)───────────────► ┌──────────┐
                                                                                 │   PAID   │
                                                                                 └──────────┘
```

### 5.2 Expired TRIAL School Access Bypass

- **File & Lines**: [SecurityUtil.java:23-47](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/util/SecurityUtil.java#L23-L47)
- **Code**:
  ```java
  public void checkSchoolSubscription(Long schoolId) {
      if (schoolRepository == null || schoolId == null) {
          return;
      }
      School school = schoolRepository.findById(schoolId)
              .orElseThrow(() -> new ResourceNotFoundException("School not found"));

      // Allow TRIAL schools always
      if ("TRIAL".equalsIgnoreCase(school.getSubscriptionStatus())) {
          return; // LINE 32: EXITS IMMEDIATELY!
      }

      // Block INACTIVE schools
      if ("INACTIVE".equalsIgnoreCase(school.getSubscriptionStatus())) {
          throw new RuntimeException("School subscription is inactive...");
      }

      // Check expiry date
      if (school.getSubscriptionEndDate() != null &&
              school.getSubscriptionEndDate().isBefore(LocalDate.now())) {
          throw new RuntimeException("School subscription has expired...");
      }
  }
  ```
- **Vulnerability**: If `school.getSubscriptionStatus()` is `"TRIAL"`, the method returns immediately on line 32. The subsequent expiry date check on lines 42-46 is never reached for TRIAL schools.
- **Further Compounding Factors**:
  1. `ScheduledTasks.java` does NOT have any cron task transitioning expired trials to `INACTIVE`.
  2. `checkAndUpdateOverdue()` only queries `subscriptionRepository.findByStatusAndDueDateBefore("UNPAID", today)`. Because schools in `TRIAL` do not have a `Subscription` record created upon trial start (`SubscriptionService:439-478`), they are never touched by this check.
- **Impact**: Any school placed in `TRIAL` retains **permanent, unlimited free access forever**, even years after the 30-day trial period has elapsed.
- **Rating**: **HIGH**

---

## Section 6: Data Seeding and Profile Vulnerabilities

### 6.1 `DataSeeder.java` Execution Analysis

- **File & Lines**: [DataSeeder.java:21-115](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/config/DataSeeder.java#L21-L115)
- **Component Annotation**: Unprofiled `@Component` implementing `CommandLineRunner`. Runs on application startup across **all Spring profiles** (`default`, `dev`, `prod`, `staging`, `test`).

#### Profile-Specific Behavior Matrix

| Target Account | Profile | Condition | Created Credentials | Security Risk |
| :--- | :--- | :--- | :--- | :--- |
| **Super Admin** | **ALL PROFILES** (including `prod`) | `adminRepository.findAll().noneMatch(role == SUPER_ADMIN)` | Phone: `0900000000`<br>Password: `Admin@2024!`<br>Role: `SUPER_ADMIN` | **CRITICAL** (Default admin credentials seeded into production databases on initial startup) |
| **School Admin** | `dev`, `default`, or any profile with `app.seed-test-data=true` | `schoolRepository.count() == 0` | Phone: `0911000002`<br>Password: `Admin@123!`<br>Role: `SCHOOL_ADMIN`<br>School: Bole Community School | **HIGH** (Predictable school admin credentials) |
| **School Admin** | `prod` (`application-prod.properties:37`: `app.seed-test-data=false`) | `app.seed-test-data=false` | Skipped | N/A |
| **Parent (Student Record)** | `dev`, `default` | `schoolRepository.count() == 0` | Phone: `0911111111`<br>Name: Kebede Tessema<br>Child: Abebe Kebede | **MEDIUM** (Test student/parent data) |

> [!WARNING]
> While `seedTestSchoolAndStudents()` checks `if (seedTestData)` (`DataSeeder:40`), `seedSuperAdmin()` is called on line 38 **unconditionally**. If the production database has no `SUPER_ADMIN`, it creates an account with default phone `0900000000` and well-known password `Admin@2024!`.

---

## Section 7: Authentication, Account Takeover, and Lockout Logic

### 7.1 Parent Registration and Phone Verification

- **File & Lines**: [ParentAuthService.java:40-119](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/service/ParentAuthService.java#L40-L119)
- **Phone Verification**: **NON-EXISTENT**.
  - No SMS OTP, verification token, or challenge-response is implemented.
  - The caller sends `{ phone, name, pin, confirmPin }`. The system immediately saves the `Parent` record.
- **Automatic Linking Exploit**:
  ```java
  // ParentAuthService:80-87
  List<Student> matchingStudents = studentRepository.findByParentPhone(request.getPhone());
  for (Student student : matchingStudents) {
      student.setParent(parent);
  }
  if (!matchingStudents.isEmpty()) {
      studentRepository.saveAll(matchingStudents);
  }
  ```
- **Impact**: Any attacker who knows a parent's phone number can register that phone number with their own PIN before the real parent does. The attacker instantly gains full access to the student's records, fee balances, receipt history, and student profile.
- **Rating**: **CRITICAL**

### 7.2 PIN Reset Flow

- **Audit Result**: **COMPLETELY ABSENT**.
- **Evidence**:
  - No `POST /api/auth/forgot-pin`, `/reset-pin`, or recovery endpoint exists in `AuthController`, `ParentAuthService`, or any other controller.
  - The only PIN modification method is `changeParentPin` ([ParentService.java:236-246](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/service/ParentService.java#L236-L246)), which requires an already-authenticated session (`getCurrentParentId()`) and the current PIN.
- **Impact**: A parent who forgets their 4-digit PIN has no mechanism to recover or reset it, resulting in permanent account abandonment.
- **Rating**: **HIGH**

### 7.3 Client IP Derivation

- **Evidence**:
  - `AuthController.java:193-199`:
    ```java
    private String getClientIp(HttpServletRequest request) {
        String xForwardedFor = request.getHeader("X-Forwarded-For");
        if (xForwardedFor != null && !xForwardedFor.isEmpty()) {
            return xForwardedFor.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
    ```
  - Identical implementations in `RateLimitFilter.java:62-70` and `SuperAdminController.java:399-406`.
- **Vulnerability**: Blind trust in the client-supplied `X-Forwarded-For` header without verifying that the request originated from a trusted reverse proxy (e.g. Nginx, Cloudflare).
- **Impact**: Any attacker can spoof any IP address (e.g. `X-Forwarded-For: 1.1.1.1`) to bypass rate limits or attribute malicious activity to benign third parties in audit logs.
- **Rating**: **HIGH**

### 7.4 Lockout Logic and Denial of Service

- **File & Lines**: [RateLimitService.java:38-47, 89-104](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/service/RateLimitService.java#L38-L47), [LoginAttemptRepository.java:18-24](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/repository/LoginAttemptRepository.java#L18-L24)
- **Mechanisms**:
  1. **Dual Rate Limiting**: An in-memory Bucket4j bucket (`loginBuckets`) tracks requests per identifier, while database table `login_attempts` tracks historical failures.
  2. **Bucket Consumes All Requests**: `bucket.tryConsume(1)` in `checkLoginRateLimit` consumes a token on **every** attempt, whether successful or failed.
  3. **No Reset on Success**: Successful authentication ([AuthService.java:121](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/service/AuthService.java#L121), [ParentAuthService.java:177](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/service/ParentAuthService.java#L177)) records a success attempt, but does **not** clear existing failed records from `login_attempts`.
  4. **Targeted Account Lockout DoS**: `checkAccountLocked(phone)` blocks the account if `countFailedAttempts(phone, now - 15min) >= 5`.
- **Impact**: An attacker can send 5 failed login attempts for any known school admin or parent phone number, locking the legitimate user out of the application for 15 minutes.
- **Rating**: **HIGH**

---

## Section 8: CORS and Cookie Configuration

### 8.1 CORS Allowed Origins

- **File & Lines**: [CorsConfig.java:15, 24-31, 53](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/config/CorsConfig.java#L15)
- **Code**:
  ```java
  @Value("${app.cors.allowed-origins:http://localhost:5173,http://localhost:5174}")
  private String[] allowedOrigins; // UNUSED PROPERTY!

  configuration.setAllowedOriginPatterns(
      Arrays.asList(
          "http://localhost:*",
          "http://127.0.0.1:*",
          "https://schoolpay.et",
          "https://*.schoolpay.et",
          "https://*.vercel.app" // VULNERABILITY!
      ));
  configuration.setAllowCredentials(true);
  ```
- **Vulnerabilities**:
  1. `app.cors.allowed-origins` defined in `application.properties` and environment variables is ignored.
  2. `https://*.vercel.app` allows **any application hosted on Vercel by anyone worldwide** to make credentialed requests (`allowCredentials=true`) to the backend. An attacker can deploy a malicious script on `evil-site.vercel.app` and access authenticated endpoints using the victim's session cookies.
- **Rating**: **CRITICAL**

### 8.2 Cookie Settings vs. Planned Deployment Domains

- **File & Lines**: [CookieUtil.java:23-32](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/util/CookieUtil.java#L23-L32), [application.properties:95-97](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/resources/application.properties#L95-L97)
- **Configured Settings**:
  - `app.cookie.secure=${COOKIE_SECURE:false}` -> Default `false`
  - `app.cookie.same-site=${COOKIE_SAME_SITE:Lax}` -> Default `Lax`
  - `app.cookie.domain=${COOKIE_DOMAIN:localhost}` -> Ignored; `CookieUtil.java` does NOT invoke `.domain()`.
  - Not overridden in `application-prod.properties`.
- **Impact on Planned Deployments**:
  - In a standard production architecture where the frontend is on `https://schoolpay.et` and the backend API is on `https://api.schoolpay.et`:
    1. Browsers will refuse cross-origin cookies sent via `POST /api/auth/refresh` when `SameSite=Lax`.
    2. `secure=false` in production exposes refresh token cookies over unencrypted channels or causes modern browsers to reject cross-origin cookies entirely.
    3. The frontend `client.ts:89-93` sends an empty body `{}` to `/auth/refresh`, relying exclusively on the cookie. When the cookie is omitted by the browser, token refresh fails with 401, breaking sessions.
- **Rating**: **HIGH**

---

## Section 9: Notifications Architecture & Preferences

### 9.1 Per-Admin Duplication & Notification Scope

- **File & Lines**: [Notification.java:19-21](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/model/Notification.java#L19-L21), [NotificationCenterService.java:55-66](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/service/NotificationCenterService.java#L55-L66), [SubscriptionPaymentService.java:163-172](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/service/SubscriptionPaymentService.java#L163-L172), [ScheduledTasks.java:133-142](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/config/ScheduledTasks.java#L133-L142)
- **Flaws Identified**:
  1. **Shared School Read State**: `Notification` has `school_id`, but no `admin_id`. If School Admin A marks notifications as read (`/api/admin/notifications/mark-all-read`), they are marked as read for School Admin B and all other administrators in that school.
  2. **Opt-Out Bypassed by `anyMatch`**: In `NotificationCenterService:59-65`, notifications are created if `anyMatch` admin wants it. When saved, it has `school_id` and is returned to **all** admins in `findBySchoolIdOrderByCreatedAtDesc`, including those who explicitly opted out.
  3. **Duplicate SMS Broadcasts**:
     - `SubscriptionPaymentService:163-172`: Loops over `adminRepository.findBySchoolId(school.getId())` and sends an identical confirmation SMS to every admin.
     - `ScheduledTasks:133-142`: Loops over all school admins and sends duplicate subscription expiry warning SMS messages.
- **Rating**: MEDIUM

### 9.2 Opt-Out Handling in the Single-Reminder Path

- **File & Lines**: [NotificationService.java:124-130, 401-449](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/service/NotificationService.java#L124-L130)
- **Code**:
  ```java
  // NotificationService:446-448
  String feeTypesStr = String.join(", ", unpaidFeeNames);
  sendPaymentReminder(student.getParent().getPhone(), student.getFullName(), feeTypesStr, totalOutstanding, period);
  return "Reminder sent to parent (" + student.getParent().getPhone() + ")";
  ```
  ```java
  // NotificationService:124-130 (inside sendPaymentReminder)
  if (parentOpt.isPresent() && !preferenceService.shouldSendSmsToParent(parentOpt.get().getId(), "payment_reminder")) {
      log.info("SMS reminder skipped — parent {} has opted out", logMasker.maskPhone(phone));
      return; // SILENT RETURN!
  }
  ```
- **Vulnerability**: While `sendBulkReminders` checks `shouldSendSmsToParent`, marks the status as `SKIPPED`, and tallies `totalSkipped`, `sendSingleReminder` does not inspect the outcome. It returns `"Reminder sent to parent (...)"` to the calling admin even when `sendPaymentReminder` aborted execution due to parent opt-out.
- **Rating**: MEDIUM

---

## Section 10: Test Suite Quality and Tenant Isolation Coverage

### 10.1 Placeholder Assertions (`assertTrue(true)`)

- **Count**: Exactly **2** placeholder assertions identified across the test suite:
  1. [OwaspComplianceTest.java:45-47](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/test/java/com/schoolpay/security/OwaspComplianceTest.java#L45-L47):
     ```java
     @Test
     public void testCrossTenantAccessBlocked() {
         assertTrue(true, "Cross-tenant access verified in StudentServiceTest, PaymentServiceTest");
     }
     ```
  2. [OwaspComplianceTest.java:154-156](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/test/java/com/schoolpay/security/OwaspComplianceTest.java#L154-L156):
     ```java
     @Test
     public void testAuditLogServiceExists() {
         assertTrue(true, "Audit logging verified in AuditLoggingTest");
     }
     ```

### 10.2 Tests Breakdown by Layer

- **Total Test Classes**: 27
- **Total Test Cases (`@Test`)**: 126

| Layer | Test Classes | Method Count | Coverage Quality & Gaps |
| :--- | :--- | :---: | :--- |
| **Service Layer** | `StudentServiceTest`, `PaymentServiceTest`, `AuthServiceTest`, `AdminServiceProfileTest`, `SchoolServiceTest`, `SchoolRegistrationServiceTest`, `CsvImportServiceTest`, `RateLimitServiceTest`, `RefreshTokenServiceTest`, `ReceiptServiceTest`, `ReportServiceTest`, `AnalyticsServiceNPlusOneTest`, `RegionalFilteringTest`, `SchoolBrandingTest`, `ParentLanguageTest`, `SubscriptionTxRefTest`, `DashboardServiceTest`, `AuditLogServiceTest` | 105 | Strong logic coverage on happy paths and input edge cases. Heavily relies on mocking. |
| **Controller Layer** | *None* | **0** | **CRITICAL GAP**: Zero `@WebMvcTest` or `MockMvc` tests. No endpoint routing, validation annotations, HTTP serialization, or `@PreAuthorize` security rules are tested at the MVC layer. |
| **Security & Integration** | `OwaspComplianceTest`, `SqlInjectionAuditTest`, `SchoolpayApplicationTests` | 13 | 2 of 7 tests in `OwaspComplianceTest` are dummy `assertTrue(true)` stubs. |
| **Utilities & Config** | `JwtUtilTest`, `CookieUtilTest`, `TenantContextTest`, `CacheAndAuditDiffTest`, `PaginationTest` | 8 | Unit tests for helper utilities. |

### 10.3 Cross-Tenant Test Coverage

- **Total Cross-Tenant Tests in Codebase**: Exactly **4** unit tests.
  1. `PaymentServiceTest:156`: `assertThrows(TenantAccessException.class, () -> paymentService.recordCashPayment(request, 2L, 1L))`
  2. `ReceiptServiceTest:95`: `assertThrows(TenantAccessException.class, () -> receiptService.generateReceipt(42L, 2L))`
  3. `StudentServiceTest:178`: `assertThrows(TenantAccessException.class, () -> studentService.getStudentFeeStatus(10L, 2L))`
  4. `SubscriptionTxRefTest:218`: `assertThrows(TenantAccessException.class, () -> subscriptionPaymentService.getSubscriptionPaymentStatus(txRef, 99L))`
- **Uncovered Cross-Tenant Surface**:
  - No cross-tenant tests for `StudentService.updateStudent`, `deactivateStudent`, or `reactivateStudent`.
  - No cross-tenant tests for `FeeTypeService` deactivation/reactivation.
  - No cross-tenant tests for `ReportService` annual, monthly, outstanding, or fee summary reports.
  - No cross-tenant tests for `CsvImportService` import status polling.
  - No cross-tenant tests for `AdminController.getPaymentAuditLog` (which lacks tenant filtering entirely).

---

## Section 11: Configuration, Bean Conflicts, DDL & Secrets

### 11.1 Bean Conflicts & CacheManagers

- **File & Lines**: [SuperAdminController.java:55](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/controller/SuperAdminController.java#L55), [CacheAndAuditDiffTest.java:190-200](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/test/java/com/schoolpay/CacheAndAuditDiffTest.java#L190-L200)
- **Analysis**:
  - `SuperAdminController` injects `@Autowired(required = false) private CacheManager cacheManager;`.
  - Spring Boot auto-configures `CaffeineCacheManager` based on `spring.cache.type=caffeine` in `application.properties:101`.
  - No conflicting `@Bean CacheManager` declarations exist in main source. In tests (`CacheAndAuditDiffTest:200`), reflection is used to inject a standalone `CaffeineCacheManager` to avoid Spring test context caching conflicts.
- **Rating**: LOW

### 11.2 `ddl-auto` Setting Per Profile

| Profile File | `spring.jpa.hibernate.ddl-auto` | Hazard Level |
| :--- | :--- | :--- |
| `application.properties` | `update` ([application.properties:8](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/resources/application.properties#L8)) | HIGH (Root default) |
| `application-prod.properties` | **NOT SPECIFIED** (Inherits `update`) | **CRITICAL** |
| `application-dev.properties` | **NOT SPECIFIED** (Inherits `update`) | MEDIUM |
| `application-staging.properties` | **NOT SPECIFIED** (Inherits `update`) | HIGH |
| `application-h2.properties` | `create` ([application-h2.properties:5](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/resources/application-h2.properties#L5)) | Acceptable for in-memory H2 |
| `src/test/.../application.properties` | `create-drop` | Acceptable for unit tests |
| `src/test/.../application-test.properties` | `create-drop` | Acceptable for unit tests |

> [!CAUTION]
> Running Hibernate with `ddl-auto=update` in production creates severe risks: Hibernate will silently mutate table schemas, alter constraint definitions, fail to drop deprecated columns, and can lock tables during application startup. Production must use `ddl-auto=validate` with schema migrations managed by Flyway or Liquibase.

### 11.3 Secrets in Tracked Files

The following sensitive credentials and keys are committed to the Git repository:

1. **Supabase Production Database Credentials**:
   - File & Line: [application.properties:1-3](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/resources/application.properties#L1-L3)
   - Values:
     - `spring.datasource.url=jdbc:postgresql://aws-0-eu-west-1.pooler.supabase.com:5432/postgres?sslmode=require`
     - `spring.datasource.username=postgres.YOUR_PROJECT_REF`
     - `spring.datasource.password=CHANGE_ME_SUPABASE_DB_PASSWORD`
   - Risk: **CRITICAL**. Live database password previously committed in tracked source code.
2. **Hardcoded Fallback JWT Secret**:
   - File & Line: [application.properties:14](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/resources/application.properties#L14)
   - Value: `CHANGE_ME_GENERATE_WITH_openssl_rand_base64_64`
   - Risk: **CRITICAL**. If `JWT_SECRET` environment variable is not supplied, tokens must fail fast.
3. **Hardcoded Seeded SuperAdmin Password**:
   - File & Line: [DataSeeder.java:59](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/config/DataSeeder.java#L59)
   - Value: `Admin@2024!`
   - Risk: **HIGH**. Known credential for `SUPER_ADMIN` account.
4. **Hardcoded Seeded SchoolAdmin Password**:
   - File & Line: [DataSeeder.java:84](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/backend/src/main/java/com/schoolpay/config/DataSeeder.java#L84)
   - Value: `Admin@123!`
   - Risk: **HIGH**. Known credential for `SCHOOL_ADMIN` account.
5. **Database Connection Details in Documentation**:
   - File & Line: [AGENT_MEMORY.md:63-67, 97-100](file:///c:/Users/hp/Desktop/School%20Pay/SchoolPay/AGENT_MEMORY.md#L63-L67)
   - Value: Live pooler host, user identifier, and command-line execution examples.
   - Risk: **HIGH**. Operational intelligence in version control.

---

## Prioritized Fix List

### Phase 1: Critical Emergency Fixes (Immediate / Day 1)

1. **Rotate Supabase Credentials and Remove Fallbacks**:
   - Rotate the database password immediately in Supabase Console.
   - Remove hardcoded database password fallback from `application.properties:3`.
   - Remove the default fallback for `jwt.secret` in `application.properties:14` (fail startup if `JWT_SECRET` is missing).
2. **Secure or Remove the Subscription Webhook**:
   - Remove `/api/admin/subscription/payment/webhook` and `/api/admin/subscription/payment/sandbox/**` from `permitAll()` in `SecurityConfig.java:53-54`.
   - Require HMAC-SHA256 signature verification or SuperAdmin authentication.
3. **Implement Webhook Cryptographic Signatures & Amount Verification**:
   - Add Telebirr and CBE Birr signature verification in `TelebirrPaymentService.java:154` and `CbePaymentService.java:151`.
   - Verify that the webhook reported amount matches `payment.getAmount()`.
4. **Fix CORS Permissive Origin Pattern**:
   - Remove `"https://*.vercel.app"` from `CorsConfig.java:30`.
   - Bind `configuration.setAllowedOrigins(Arrays.asList(allowedOrigins))` to use the environment property `app.cors.allowed-origins`.
5. **Implement OTP Verification for Parent Registration**:
   - Require SMS OTP verification before creating the `Parent` record in `ParentAuthService.java:40`.
   - Never link students automatically by unverified phone number.

### Phase 2: High Priority Architectural & Security Remediations (Sprint 1)

6. **Fix Trial School Subscription Expiry Logic**:
   - In `SecurityUtil.java:31-33`, check `school.getSubscriptionEndDate()` for TRIAL schools before granting access.
   - Add a scheduled task in `ScheduledTasks.java` transitioning expired trials to `INACTIVE`.
7. **Fix Cross-Tenant Leak in Payment Audit Log**:
   - Update `AdminController.java:501` (`/audit-logs/payment/{paymentId}`) to verify that `payment.getSchool().getId()` matches `securityUtil.getCurrentSchoolId()`.
8. **Fix AuditLogService Async Proxy Bypass**:
   - In `AuditLogService.java:112-149`, remove `this.log(...)` self-invocation. Inject `AuditLogService self` or have callers invoke `log(...)` directly through the Spring bean proxy.
9. **Configure Dedicated ThreadPoolTaskExecutor and Context Decorators**:
   - Declare a `ThreadPoolTaskExecutor` bean with bounded pool size and queue capacity.
   - Configure a `TaskDecorator` to copy `TenantContext` and `SecurityContext` to asynchronous threads.
10. **Implement Atomic Concurrency Control for Payments**:
    - Add `@Transactional` to `PaymentService.java:79` (`recordCashPayment`).
    - Add a database unique constraint on `payments(student_id, fee_type_id, payment_month, payment_year, status)` or optimistic locking via `@Version` on `Payment.java`.
    - Implement conditional update in webhooks: `UPDATE payments SET status = 'PAID' WHERE tx_ref = :txRef AND status = 'PENDING'`.
11. **Sanitize Reverse Proxy IP Handling**:
    - Do not read raw `X-Forwarded-For` from untrusted clients. Configure Tomcat's `RemoteIpValve` or verify trusted proxy CIDR ranges.
12. **Implement PIN Reset Endpoint**:
    - Implement `POST /api/auth/parent/forgot-pin` and `POST /api/auth/parent/reset-pin` using SMS OTP verification.
13. **Set Production DDL Mode to Validate**:
    - In `application-prod.properties`, explicitly set `spring.jpa.hibernate.ddl-auto=validate`.

### Phase 3: Medium Priority Enhancements & Polish (Sprint 2)

14. **Fix Single Reminder Opt-Out Reporting**:
    - Update `NotificationService.java:401` to check `preferenceService.shouldSendSmsToParent(...)` and return accurate feedback when reminders are skipped.
15. **Per-Admin Notification Scoping**:
    - Add `admin_id` column to `notifications` or introduce a `notification_reads` join table so marking notifications read does not affect other admins.
16. **Fix `DashboardService` Cache Bypass and Filtering**:
    - Fix `DashboardService.java:128-131` so it properly filters by `month` and `year` instead of calling `this.getDashboardStats(schoolId)`.
17. **Production Cookie Cross-Origin Configuration**:
    - For cross-subdomain/cross-site architectures, configure `COOKIE_SECURE=true` and `COOKIE_SAME_SITE=None`.
18. **Eliminate Placeholder Assertions & Add Controller Tests**:
    - Replace `assertTrue(true)` in `OwaspComplianceTest.java:45,154` with real HTTP assertions.
    - Add `@WebMvcTest` suite covering `AdminController`, `ParentController`, and `PaymentController` for role and tenant enforcement.
19. **Disable DataSeeder SuperAdmin Creation in Production**:
    - Annotate `seedSuperAdmin()` with `@Profile("!prod")` or require explicit environment flag `SEED_ADMIN_PASSWORD`.
