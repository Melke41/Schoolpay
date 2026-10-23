# Multi-Tenant Isolation & Async Context Propagation Guide

SchoolPay is a multi-tenant platform where each school is an isolated tenant. A vulnerability where School A accesses or mutates School B's data is catastrophic. This document describes the three-layer defense-in-depth architecture, developer rules, and checklist for adding new tenant entities.

---

## 1. Defense-in-Depth Architecture (3 Layers)

```
[Layer 1: Application Layer]
   - Explicit schoolId parameter on every tenant query
   - Automated ArchUnit tests enforced at compile/test time
   - Safe API conventions: Cross-tenant access returns generic HTTP 404
   - Explicit @CrossTenantAccess annotations required for any unscoped lookup

[Layer 2: Test Suite Backstop]
   - CrossTenantAttackIT dynamically discovers all /api/admin/** and /api/parent/** routes
   - Proves School A admin targeting School B resource IDs returns 404 with 0 mutations
   - Concurrency tests prove async tasks never swap schoolId

[Layer 3: Database Backstop (PostgreSQL Row-Level Security)]
   - Flyway V5 RLS policies on all tenant tables (students, fee_types, payments, subscriptions, notifications, reminder_logs, audit_logs, import_jobs)
   - Fail-closed: missing or empty setting returns 0 rows
   - Transaction-local `set_config('app.current_school_id', ..., true)`
   - Super admin / system bypass via `app.bypass_rls = 'on'`
```

---

## 2. Developer Rules & Conventions

### Rule 1: Always Scope Repository Queries by `schoolId`
- **NEVER** use `findById`, `deleteById`, or `existsById` on tenant repositories in business controllers or services.
- **ALWAYS** declare and use school-scoped alternatives:
  ```java
  Optional<Student> findByIdAndSchoolId(Long id, Long schoolId);
  Optional<FeeType> findByIdAndSchoolId(Long id, Long schoolId);
  Optional<Payment> findByIdAndSchoolId(Long id, Long schoolId);
  ```
- If an unscoped method must be called (e.g. for super-admin views or payment gateway webhooks that look up by `txRef`), the calling class or method **MUST** be annotated with `@CrossTenantAccess(reason = "...")`. The build will fail otherwise via ArchUnit.

### Rule 2: Cross-Tenant Access Always Returns HTTP 404 (Not 403)
- If School A attempts to access or mutate a resource belonging to School B, return **HTTP 404 NOT FOUND** (`ResourceNotFoundException`).
- Why: Returning 403 reveals the resource exists, leaking school information and enumeration attack surface.
- For internal logging and security alerts, throw `TenantAccessException`. `GlobalExceptionHandler` logs `CROSS_TENANT_ACCESS_ATTEMPT` with masked caller details and responds with standard HTTP 404.

### Rule 3: Async & Scheduled Context Propagation
- **Pass `schoolId` explicitly as a method argument** to `@Async` methods (e.g. `auditLogService.logAdminAction(..., schoolId, ...)` or `csvImportService.processImportAsync(jobId, rows, schoolId, actorPhone)`).
- **Never rely on `ThreadLocal` or `SecurityContext` inside async threads**.
- The `ContextCopyingTaskDecorator` on `ThreadPoolTaskExecutor` automatically clones `TenantContext` and `SecurityContext` and **always clears it in a `finally` block**.
- Scheduled jobs that iterate schools (`ScheduledTasks`) must set and clear `TenantContext` per school in a `try ... finally { TenantContext.clear(); }` block:
  ```java
  for (School school : schools) {
      try {
          TenantContext.setCurrentSchoolId(school.getId());
          // process school
      } finally {
          TenantContext.clear();
      }
  }
  ```

### Rule 4: Webhooks Have No JWT
- Gateway webhooks (Telebirr, CBE) arrive without an authenticated school session.
- **Never trust a school ID in the webhook body**.
- Look up the payment or subscription record strictly by gateway `txRef`, extract the authentic `school` from the loaded entity, bind `TenantContext` in a `try/finally` block, and process.

### Rule 5: Cache Keys Must Be Tenant-Prefixed
- Any `@Cacheable` or `@CacheEvict` method on tenant-specific data **must** incorporate `schoolId` in the cache key:
  ```java
  @Cacheable(value = "fee-types", key = "#schoolId + '::active'")
  public List<FeeTypeResponse> getActiveFeeTypes(Long schoolId) { ... }
  ```
- Eviction must evict only the specific school's cache slice.

### Rule 6: File Storage Paths Must Be Namespaced
- All file uploads (logos, receipts, attachments) must be namespaced by school ID:
  - Path format: `school-logos/{schoolId}/{filename}`
- On deletion or read, validate that the requested path starts with `school-logos/{schoolId}/`.

---

## 3. Checklist: Adding a New Tenant Entity

When creating a new entity that belongs to a school (e.g. `TransportRoute`, `ExamGrade`):

1. **Entity Definition**:
   - [ ] Add `school_id` foreign key column (non-nullable).
   - [ ] Add `@ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "school_id", nullable = false) private School school;`.

2. **Repository**:
   - [ ] Declare `Optional<T> findByIdAndSchoolId(Long id, Long schoolId);`.
   - [ ] Declare `List<T> findBySchoolId(Long schoolId);`.
   - [ ] Do NOT use unscoped `findById` / `deleteById` in any service.

3. **Service & Controller**:
   - [ ] Extract `schoolId` from `securityUtil.getCurrentSchoolId()` (never from `@RequestParam` or `@RequestBody`).
   - [ ] Use `findByIdAndSchoolId(id, schoolId).orElseThrow(() -> new ResourceNotFoundException(...))`.
   - [ ] If caching, use `key = "#schoolId + '::...'"` in cache annotations.

4. **Flyway Migration & RLS**:
   - [ ] In the migration script, enable RLS:
     ```sql
     ALTER TABLE new_tenant_table ENABLE ROW LEVEL SECURITY;
     CREATE POLICY tenant_isolation_new_table ON new_tenant_table
         FOR ALL TO schoolpay_app
         USING (
             current_setting('app.bypass_rls', true) = 'on'
             OR (
                 NULLIF(current_setting('app.current_school_id', true), '') IS NOT NULL
                 AND school_id = NULLIF(current_setting('app.current_school_id', true), '')::bigint
             )
         );
     ```

5. **Test Verification**:
   - [ ] Run `TenantIsolationArchitectureTest` — verify ArchUnit rules pass.
   - [ ] Add cross-tenant attack test cases in `CrossTenantAttackIT`.
