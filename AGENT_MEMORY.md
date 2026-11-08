# SchoolPay — Agent Memory & Project Context

## What This File Is
This file is the single source of truth for any AI agent 
continuing work on SchoolPay. Read this entire file before 
doing anything. Never ask the developer questions that are 
answered here.

---

## Project Identity
- Name: SchoolPay
- Type: Multi-tenant SaaS school payment management system
- Purpose: Enables parents in Ethiopia to pay school fees 
  digitally via Telebirr and CBE Birr
- Target market: Private schools in Ethiopia
- Stage: COMPLETE — All 10 Phases Finished. SchoolPay is Production Ready.

---

## Monorepo Structure
```
SchoolPay/
├── backend/ # Spring Boot 3 REST API (Java 17)
├── frontend/ # React 18 + Vite PWA (TypeScript)
├── docs/ # Architecture notes
├── AGENT_MEMORY.md # This file
└── README.md
```

---

## Tech Stack

### Backend
- Java 17 (project targets Java 17 bytecode, runs on Java 17-25)
- Spring Boot 3.5.x
- Spring Security 6 with JWT (jjwt library)
- Spring Data JPA + Hibernate
- Flyway (flyway-core, flyway-database-postgresql) — versioned schema migrations
- PostgreSQL (Supabase) — production database
- Embedded PostgreSQL 16 (`io.zonky.test`) — test database (real PostgreSQL binaries started by JVM, NO Docker)
- Apache POI 5.2.5 — Excel report generation
- OpenPDF 1.3.30 — PDF receipt generation
- BCrypt — password hashing
- HikariCP — connection pooling

### Frontend
- React 18 + Vite (PWA)
- TypeScript (strict mode — no any types)
- Tailwind CSS
- TanStack Query v5 (object syntax ONLY)
- Zustand — auth state management
- React Hook Form — form handling
- Axios — HTTP client
- Recharts — charts and data visualization

---

## Database: Supabase PostgreSQL

### Connection:
See backend/.env for database connection parameters.

### Tables (all created by Hibernate auto-ddl):
- schools
- admins
- students
- fee_types
- payments
- subscriptions
- notifications
- reminder_logs
- notification_preferences
- refresh_tokens
- login_attempts
- audit_logs

### Multi-tenancy:
- Every table has school_id column
- schoolId always comes from JWT — NEVER from request body
- TenantContext (ThreadLocal) clears after every request
- TenantAccessException thrown on cross-tenant access

---

## How to Start the Project

### Start Backend (PowerShell):
```powershell
$env:JAVA_HOME = "C:\Program Files\Java\jdk-25.0.2"
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
# Connection parameters and secrets are loaded from backend/.env (see backend/.env.example)
cd 'C:\Users\hp\Desktop\School Pay\SchoolPay\backend'
.\mvnw -DskipTests spring-boot:run
```

### Start Frontend (PowerShell):
```powershell
cd 'C:\Users\hp\Desktop\School Pay\SchoolPay\frontend'
npm run dev
```

### URLs:
- Backend: http://localhost:8080
- Frontend: http://localhost:5173 or http://localhost:5174
- Health check: GET http://localhost:8080/api/health

---

## Test Credentials
- Super Admin: phone=0900000000 / password: see backend/.env (seeded via DataSeeder)
- School Admin: phone=0911000003 / password: see backend/.env (seeded via DataSeeder)
- School: Rift Valley Academy (ID: 3, Alaba, Ethiopia)
- Students: Abebe Kebede (ID:2), Sara Tadesse (ID:3), 
  Dawit Haile (ID:4)
- Fee Types: Grade 5 Tuition (ID:2, ETB 450), 
  Grade 4 Tuition (ID:3, ETB 400), Bus Fee (ID:4, ETB 150)

---

## Critical Conventions — Never Break These

### Backend:
1. schoolId ALWAYS from JWT via securityUtil.getCurrentSchoolId()
2. adminId ALWAYS from JWT via securityUtil.getCurrentAdminId()
3. All responses wrapped in ApiResponse.success(data, message)
4. Receipt endpoint returns raw bytes — NOT ApiResponse
5. Report endpoint returns raw bytes — NOT ApiResponse
6. BCrypt for all password hashing — never plain text
7. BigDecimal for all monetary amounts — never float/double
8. Receipt number format: SP-{YEAR}-{6-digit-padded-ID}
9. Payment amount comes from feeType.amount — never from client
10. Duplicate payment check: same studentId + feeTypeId + 
    month + year + PAID status = blocked
11. Docker is NOT available on the dev machine: never use Testcontainers or suggest docker commands for local work
12. All schema changes go through a new Flyway migration. Never use ddl-auto=update/create. Entity changes without a matching migration fail SchemaMigrationTest
13. Never leave a branch in a non-compiling state. Run mvnw compile before every commit.

### Frontend:
1. TanStack Query v5 object syntax ONLY:
   useQuery({ queryKey: [...], queryFn: ... })
   useMutation({ mutationFn: ... })
   queryClient.invalidateQueries({ queryKey: [...] })
2. All API calls through /frontend/src/api/client.ts axios instance
3. API URL resolved dynamically via VITE_API_BASE_URL (defaults to 'http://localhost:8080/api' in dev; validated on startup via envCheck.ts)
4. Auth state from Zustand store — never directly from localStorage
5. Token stored under key: schoolpay_token
6. User stored under key: schoolpay_user
7. Protected routes check isInitialized before redirecting
8. All monetary amounts displayed as: ETB X,XXX.XX
9. Never use any types — TypeScript strict throughout
10. All mutations must invalidate related queries

### CORS:
- Allowed origins: localhost:5173, localhost:5174, 
  127.0.0.1:5173, 127.0.0.1:5174
- If new port needed, add to CorsConfig.java

---

## Roles & Access
- SUPER_ADMIN: access to /api/superadmin/** and /api/profile/**
- SCHOOL_ADMIN: access to /api/admin/** and /api/profile/**
- PARENT: access to /api/parent/** (Phase 3 — not built yet)

---

## API Endpoints (All Built & Tested)

### Public:
- POST /api/auth/login
- POST /api/auth/parent-login (stub — returns error for now)
- GET /api/health

### Super Admin (/api/superadmin/**):
- POST /api/superadmin/schools
- GET /api/superadmin/schools
- GET /api/superadmin/schools/{id}
- PUT /api/superadmin/schools/{id}/subscription
- POST /api/superadmin/schools/{schoolId}/start-trial
- POST /api/superadmin/admins
- GET /api/superadmin/admins
- GET /api/superadmin/admins/school/{schoolId}
- PUT /api/superadmin/admins/{id}/toggle
- GET /api/superadmin/subscriptions/{id}/invoice (returns PDF bytes)
- GET /api/superadmin/subscriptions/analytics/revenue
- GET /api/superadmin/analytics
- GET /api/superadmin/reports/system-summary (returns Excel or PDF bytes)
- GET /api/superadmin/reports/revenue (returns Excel or PDF bytes)
- GET /api/superadmin/reports/schools-performance (returns Excel bytes)

### Admin (/api/admin/**):
- GET /api/admin/dashboard/stats
- GET /api/admin/trial/status
- POST /api/admin/students
- GET /api/admin/students
- GET /api/admin/students/active
- GET /api/admin/students/{id}
- PUT /api/admin/students/{id}
- PUT /api/admin/students/{id}/deactivate
- PUT /api/admin/students/{id}/reactivate
- GET /api/admin/students/{id}/fee-status
- POST /api/admin/fees
- GET /api/admin/fees
- GET /api/admin/fees/active
- PUT /api/admin/fees/{id}/deactivate
- PUT /api/admin/fees/{id}/reactivate
- POST /api/admin/payments/cash
- GET /api/admin/payments
- GET /api/admin/payments/student/{studentId}
- GET /api/admin/payments/summary
- GET /api/admin/payments/{paymentId}/receipt (returns PDF bytes)
- GET /api/admin/reports/monthly (returns Excel bytes)
- GET /api/admin/reports/annual (returns Excel or PDF bytes)
- GET /api/admin/reports/student/{id} (returns Excel or PDF bytes)
- GET /api/admin/reports/outstanding (returns Excel or PDF bytes)
- GET /api/admin/reports/fee-summary (returns Excel or PDF bytes)
- GET /api/admin/analytics
- POST /api/admin/subscription/pay
- GET /api/admin/subscription/payment/status/{txRef}
- POST /api/admin/subscription/payment/webhook (public)
- POST /api/admin/subscription/payment/sandbox/confirm/{txRef} (public)
- GET /api/admin/subscription/history
- GET /api/admin/subscription/invoice/{subscriptionId} (returns PDF bytes)

### Profile (/api/profile/**):
- GET /api/profile
- PUT /api/profile/name
- PUT /api/profile/password
- GET /api/profile/notification-preferences
- PUT /api/profile/notification-preferences

---

## Frontend Pages & Routes

### Public:
- /login → LoginPage.tsx

### Super Admin:
- /superadmin/dashboard → SuperAdminDashboardPage.tsx
- /superadmin/schools → SuperAdminSchoolsPage.tsx

### School Admin:
- /admin/dashboard → AdminDashboardPage.tsx (bar chart, stats)
- /admin/students → AdminStudentsPage.tsx (CRUD + fee status modal)
- /admin/fees → AdminFeesPage.tsx (CRUD + deactivate/reactivate)
- /admin/payments → AdminPaymentsPage.tsx (record + filters + export)
- /admin/profile → AdminProfilePage.tsx (name edit + password change)

### Parent (Phase 3 — not built yet):
- /parent/home → ParentHomePage.tsx (placeholder)
- /parent/pay → ParentPayPage.tsx (placeholder)
- /parent/history → ParentHistoryPage.tsx (placeholder)

---

## Design System Components
All in /frontend/src/components/common/:
- Button.tsx (variants: primary, secondary, danger, ghost)
- Badge.tsx (variants: success, warning, error, info, neutral)
- Card.tsx (padding: sm, md, lg)
- Input.tsx (with label, error, hint)
- Modal.tsx (sizes: sm, md, lg — closes on Escape and backdrop)
- Skeleton.tsx (variants: line, card, table)
- EmptyState.tsx (icon, title, description, optional action)
- ErrorBoundary.tsx (class component)
- QueryError.tsx (for TanStack Query errors)
- ProtectedRoute.tsx (checks isInitialized before redirect)

---

## Git Commit History (Key Milestones)
- chore: initialize SchoolPay monorepo — Phase 0 Step 1
- feat: Spring Boot core config — JWT, Security, CORS, 
  multi-tenancy foundation, global exception handler
- feat: database schema — JPA entities, repositories, 
  super admin seeder
- feat: React PWA frontend core — routing, auth store, 
  protected routes, base layouts, placeholder pages
- feat: authentication — admin login API, JWT flow, 
  functional login page, role-based redirect
- feat: school and admin management — CRUD endpoints, 
  super admin dashboard and schools page
- feat: student management — CRUD, tenant isolation, 
  admin students page with search and filters
- feat: fee type management — complete with 
  deactivate/reactivate
- feat: cash payment recording — RecordCashPayment API, 
  PaymentService with duplicate prevention and tenant isolation
- feat: payment frontend — AdminPaymentsPage with filters 
  and summary cards, admin dashboard monthly stats
- feat: Phase 2 Step 1 — enhanced admin dashboard with 
  charts, 6-month trend, fee breakdown, recent payments
- feat: Phase 2 Step 2 — PDF receipt generation with 
  OpenPDF, download receipt button on payments table
- feat: Phase 2 Step 3 — monthly Excel report with 3 sheets, 
  payment records, summary and outstanding fees
- feat: Phase 2 Step 4 — student fee status view with 
  per-fee paid/unpaid breakdown, quick pay flow, 
  payment history
- feat: Phase 2 Step 5 — admin profile page, inline name 
  edit, secure password change with strength indicator
- feat: Phase 2 Step 6 — UI/UX polish pass, design system 
  components, skeletons, empty states, error boundaries, 
  mobile responsive sidebar
- chore: migrate database from Aiven MySQL to Supabase 
  PostgreSQL
- fix: hardcode API base URL in axios client to resolve 
  VITE_API_BASE_URL not being picked up by Vite
- feat: Phase 3 Step 1 — parent registration and login, 
  PIN auth, auto-link students by phone, parent login page UI
- feat: Phase 3 Step 2 — parent dashboard, student lookup, 
  current month fee status, payment history, mobile-first UI
- feat: Phase 3 Step 3 — parent payment history page with filters, 
  parent profile page with PIN change
- feat: Phase 3 Step 4 — Telebirr payment integration with sandbox mode, 
  pay page, payment result page, webhook handler
- feat: Phase 4 Step 1 — Africa's Talking SMS integration, payment confirmation, welcome and reminder SMS, sandbox mode logging
- feat: Phase 4 Step 2 — bulk and single SMS payment reminders, reminder result modal, reminder log tracking
- feat: Phase 4 Step 3 — in-app notification center, notification bell with unread count, event-driven notifications
- feat: Phase 4 Step 4 — subscription management, revenue tracking, scheduled overdue checks, subscription dashboard
- feat: Phase 4 Step 5 — notification preferences for admins and parents, subscription expiry warnings, Phase 4 COMPLETE
- feat: Phase 5 Step 1 — school subscription payment flow, SPY txRef prefix, sandbox confirm, revenue tracking
- feat: Phase 5 Step 2 — subscription invoice PDF generation, payment history, super admin revenue analytics
- feat: Phase 5 Step 3 — trial management, trial banner, subscription widget on dashboard, Phase 5 COMPLETE

---

## Current Status
- Phase 0: COMPLETE
- Phase 1 (Core Foundation): COMPLETE (all 6 steps)
- Phase 2 (Payments & Reports): COMPLETE (all 6 steps)
- Phase 3 (Parent Portal): COMPLETE (all 8 steps)
- Phase 4 (Notifications & Alerts): COMPLETE (all 5 steps)
- Phase 5 (Subscription Billing): COMPLETE (all 3 steps)
- Phase 6 (Reports & Analytics): COMPLETE (all 3 steps)
- Phase 7 (Security Hardening): COMPLETE (all 5 steps)
- Phase 8 (DevOps & Deployment): COMPLETE (all 5 steps)
- Phase 9 (Multi-School Onboarding): COMPLETE (all 5 steps)
- Phase 10 (Refinement & Hardening): COMPLETE (all 7 steps)
- Project Status: PRODUCTION READY

---

## Phase 3: Parent Portal (COMPLETE)
- Step 1: Parent auth — phone + PIN registration and login (COMPLETE)
- Step 2: Student lookup & fee status — parent dashboard, fee breakdown, payment history (COMPLETE)
- Step 3: Payment history page with filters & parent profile page with PIN change (COMPLETE)
- Step 4: Telebirr payment integration with sandbox mode (COMPLETE)
- Step 5: CBE Birr payment integration with sandbox mode and unified payment method badges (COMPLETE)
- Step 6: Payment confirmation + digital receipt view, in-app receipt viewer, Web Share API, SMS stub (COMPLETE)
- Step 7: Payment history refinements — yearly overview chart, search, payment status badges (COMPLETE)
- Step 8: PWA install prompt, offline support, service worker cache strategy, offline banner (COMPLETE)

---

## Phase 4: Notifications (COMPLETE)
- Step 1: Africa's Talking SMS setup & integration (COMPLETE)
  - Africa's Talking Java SDK integrated via JitPack repository (`com.github.AfricasTalkingLtd.africastalking-java:core:v3.5.3`)
  - SMS Config:
    - Africa's Talking sandbox works with `username=sandbox` (default)
    - Production requires `AT_USERNAME` and `AT_API_KEY` env vars
    - Sender ID configured via `sms.africastalking.sender-id=${AT_SENDER_ID:SchoolPay}`
  - Phone format handling:
    - `09xx` → `+2519xx`
    - `07xx` → `+2517xx`
    - `+251...` and `251...` preserved / formatted with leading `+`
  - NotificationService methods:
    - `sendPaymentConfirmation(phone, studentName, amount, feeTypeName, period, txRef)`: triggers on cash payments and digital webhook payments
    - `sendPaymentReminder(phone, studentName, feeTypeName, amount, period)`: ready for reminder broadcasts
    - `sendRegistrationWelcome(phone, parentName, studentName)`: triggers on parent registration
    - `sendOtp(phone, otp)`: ready for OTP login feature in Phase 4
    - `sendSms(phone, message, type)`: core dispatch with sandbox logging and non-blocking try/catch
  - Super admin test endpoint: `GET /api/superadmin/sms/test?phone={phone}`
  - Frontend indicator: Super Admin dashboard shows SMS Notifications status card
- Step 2: SMS Payment Reminders — Bulk and Single (COMPLETE)
  - Backend:
    - `ReminderLog` entity & `ReminderLogRepository` tracking history of reminder blasts per school
    - `NotificationService.sendBulkPaymentReminders(schoolId, month, year)`:
      - Checks all active students and fee types (skipping BUS if not enrolled)
      - Classifies students into: SENT (unpaid with parent account), SKIPPED (unpaid without parent account), PAID (all fees paid)
      - Individual SMS failures wrapped safely in try/catch
      - Persists `ReminderLog` with audit phone and timestamp
      - Returns `ReminderResult` with counts and student-by-student details
    - `NotificationService.sendSingleReminder(studentId, schoolId)`:
      - Validates student tenant ownership
      - Throws 400 Bad Request if student has no unpaid fees ("Student has no outstanding fees")
      - Throws 400 Bad Request if student has no parent account ("Student has no linked parent account")
      - Sends reminder SMS and returns confirmation message
    - Endpoints in `AdminController`:
      - `POST /api/admin/reminders/bulk?month={month}&year={year}`
      - `POST /api/admin/reminders/student/{studentId}`
  - Frontend:
    - `src/api/reminders.ts` client with `sendBulkReminders` and `sendStudentReminder`
    - `AdminPaymentsPage`: "📢 Send Reminders" button next to "Export Report" with pending state
    - `Reminder Result Modal`: Displays summary counts (Reminders Sent, Skipped, Already Paid) and per-student detail breakdown table with SENT / SKIPPED / PAID badges
    - `AdminStudentsPage`: Per-student `📢` button in table actions with isolated loading indicator and inline toast banners for success/error
- Step 3: In-App Notification Center (COMPLETE)
  - Backend:
    - `Notification` entity extending `BaseEntity` (`school`, `type`, `title`, `message`, `isRead`, `referenceId`, `referenceType`)
    - Types: `PAYMENT_RECEIVED`, `REMINDER_SENT`, `STUDENT_ADDED`, `FEE_CONFIGURED`, `SUBSCRIPTION_EXPIRING`
    - `NotificationRepository`:
      - `findTop20BySchoolIdOrderByCreatedAtDesc(schoolId)`
      - `findBySchoolIdAndIsReadFalse(schoolId)`
      - `countBySchoolIdAndIsReadFalse(schoolId)`
    - `NotificationCenterService`:
      - `createNotification(schoolId, type, title, message, referenceId, referenceType)`: non-blocking fire-and-forget
      - `getNotifications(schoolId)`: maps top 20 to DTO with backend `timeAgo` ("Just now", "X minutes ago", "X hours ago", "X days ago")
      - `getUnreadCount(schoolId)`: returns active unread badge count
      - `markAllAsRead(schoolId)`: bulk updates unread to read
      - `markAsRead(notificationId, schoolId)`: scoped to school tenant
    - `NotificationController` (`/api/admin/notifications`):
      - `GET /` — top 20 notifications
      - `GET /unread-count` — badge counter
      - `PUT /mark-all-read` — mark all as read
      - `PUT /{id}/read` — mark single notification as read
    - Event triggers integrated:
      - `PaymentService.recordCashPayment()` → `PAYMENT_RECEIVED`
      - `TelebirrPaymentService.handleWebhook()` → `PAYMENT_RECEIVED`
      - `CbePaymentService.handleWebhook()` → `PAYMENT_RECEIVED`
      - `StudentService.createStudent()` → `STUDENT_ADDED`
      - `NotificationService.sendBulkPaymentReminders()` → `REMINDER_SENT`
  - Frontend:
    - `src/api/notifications.ts` (`getNotifications`, `getUnreadCount`, `markAllAsRead`, `markAsRead`)
    - `NotificationBell` component:
      - Polls unread count every 30 seconds (`refetchInterval: 30000`)
      - Fetches notifications only when dropdown is open (`enabled: isOpen`)
      - Red badge with unread count (e.g. 9+)
      - Blue highlight for unread notifications, white for read
      - Mark all as read button and per-item click to mark as read
      - Invalidates both query keys on read actions
      - Type-specific icons (💳 Payment, 📢 Reminder, 👤 Student, 💰 Fee, ⚠️ Subscription, 🔔 Default)
    - Embedded in `AdminLayout` top bar next to admin profile
- Step 4: Subscription Management (COMPLETE)
  - Backend:
    - `Subscription` entity updated with `dueDate` and `notes`
    - `SubscriptionRepository` with period lookups, status filtering, and `findLatestPerSchool()`
    - `SubscriptionService`:
      - `createMonthlySubscription(schoolId, month, year, amount)`
      - `markSubscriptionPaid(id, notes)`: sets status=PAID, activates school status to ACTIVE, extends `subscriptionEndDate`, and dispatches notification
      - `markSubscriptionOverdue(id)`: sets status=OVERDUE, sets school status to INACTIVE, sends warning SMS to school admin
      - `generateMonthlySubscriptionsForAllSchools(month, year, defaultAmount)`: idempotent batch generator (default ETB 1500)
      - `checkAndUpdateOverdue()`: flags past-due unpaid subscriptions
      - `getCurrentSubscription(schoolId, month, year)`: provides real or synthetic UNPAID status
      - `getSubscriptionSummary()`: dashboard aggregates for active, trial, inactive, overdue, monthly & lifetime revenue
    - `ScheduledTasks` (`@EnableScheduling`):
      - Daily 06:00 UTC (09:00 AM Addis Ababa): automated overdue checks
      - 1st of month 05:00 UTC (08:00 AM Addis Ababa): automated monthly subscription generation
    - Subscription Enforcement:
      - `SecurityUtil.checkSchoolSubscription(schoolId)` protects write endpoints (`POST /api/admin/payments/cash`, `POST /api/admin/students`, `POST /api/admin/fees`)
      - TRIAL schools always granted access; INACTIVE or expired subscriptions blocked; read endpoints (GET) never blocked
    - `SubscriptionController` (`/api/superadmin/subscriptions`):
      - `GET /summary`, `GET /`, `GET /school/{schoolId}`, `POST /generate`, `PUT /{id}/mark-paid`, `PUT /{id}/mark-overdue`, `GET /overdue`
    - `AdminController`:
      - `GET /api/admin/subscription/current`
  - Frontend:
    - `src/api/subscriptions.ts` (`getSubscriptionSummary`, `getAllSubscriptions`, `generateSubscriptions`, `markSubscriptionPaid`, `getCurrentSubscription`)
    - `SuperAdminDashboardPage`: Active/Trial/Inactive/Overdue cards and Subscription Revenue highlight banner with navigation
    - `SuperAdminSubscriptionsPage` (`/superadmin/subscriptions`):
      - Real-time summary metrics & monthly/all-time revenue cards
      - "Generate This Month's Subscriptions" button with pending states
      - Subscriptions table with status badges (PAID, UNPAID, OVERDUE), filters by status/month/year, and "Mark Paid" modal with notes
    - `AdminProfilePage`: Embedded subscription status card showing validity date, monthly fee, status badge, and overdue contact notice
    - Navigation: Subscriptions route added to `App.tsx` and sidebar link added to `AdminLayout.tsx`
- Step 5: Notification Preferences & Cleanup (COMPLETE)
  - Backend:
    - `NotificationPreference` entity (`admin`, `parent`, `notifyPaymentReceived`, `notifyStudentAdded`, `notifyReminderSent`, `notifySubscriptionExpiring`, `smsPaymentConfirmation`, `smsPaymentReminder`, `smsGeneralUpdates`)
    - Opt-out model: all preferences default to true on creation and never null in DB
    - `NotificationPreferenceRepository` with `findByAdminId` and `findByParentId`
    - `NotificationPreferenceService`:
      - `getAdminPreferences`, `updateAdminPreferences`
      - `getParentPreferences`, `updateParentPreferences`
      - `shouldNotifyAdmin(adminId, type)`: evaluated before creating notification
      - `shouldSendSmsToParent(parentId, type)`: evaluated before sending SMS
    - Preference enforcement:
      - `NotificationCenterService.createNotification`: checks admin preferences before persisting notifications
      - `NotificationService.sendPaymentReminder`: checks parent preference before sending reminder SMS
      - `NotificationService.sendBulkPaymentReminders`: skips opted-out parents
    - Automated Subscription Expiry Warning:
      - `ScheduledTasks.checkExpiringSubscriptions`: runs daily at 06:00 UTC (09:00 AM Addis Ababa)
      - Identifies schools expiring in exactly 7 days
      - Dispatches in-app warning notification and sends warning SMS to school admins
    - Endpoints in `ProfileController`:
      - `GET /api/profile/notification-preferences`
      - `PUT /api/profile/notification-preferences`
  - Frontend:
    - `src/components/common/Toggle.tsx`: reusable modern toggle switch component
    - `src/api/notifications.ts`: `getNotificationPreferences`, `updateNotificationPreferences`
    - `AdminProfilePage`: Notification preferences card with toggles for payment received, student added, reminder sent, subscription expiring
    - `ParentProfilePage`: SMS preferences card with toggles for payment confirmations, payment reminders, general updates

---

## Phase 5: Subscription Billing (COMPLETE)
- Step 1: School Subscription Payment Flow (COMPLETE)
  - Backend:
    - `PaymentConfig` updated with `schoolpayMerchantPhone`, `schoolpayMerchantAccount`, `schoolpayAccountName`
    - DTOs: `SubscriptionPaymentRequest` (`subscriptionId`, `paymentMethod`), `SubscriptionPaymentInitResponse`
    - `SubscriptionPaymentService`:
      - `initiateSubscriptionPayment(request, schoolId)`: validates tenant ownership, prevents duplicate payment on PAID subscriptions, generates `SPY-{schoolId}-{subscriptionId}-{uuid8}` txRef, saves PENDING note, returns checkoutUrl
      - `confirmSubscriptionPayment(txRef)`: marks subscription PAID, sets `paidAt`, sets `school.subscriptionStatus = "ACTIVE"` and extends `school.subscriptionEndDate` to end of next month, creates in-app notification and sends SMS to school admin
      - `getSubscriptionPaymentStatus(txRef, schoolId)`: queries status with tenant isolation
    - `SubscriptionPaymentController` (`/api/admin/subscription`):
      - `POST /pay`: initiates subscription payment
      - `GET /payment/status/{txRef}`: checks payment status
      - `POST /payment/webhook`: public webhook endpoint
      - `POST /payment/sandbox/confirm/{txRef}`: public sandbox simulation endpoint
    - `SecurityConfig`: public access permitted for subscription webhook & sandbox confirm endpoints
  - Frontend:
    - `src/api/subscription-payment.ts`: `initiateSubscriptionPayment`, `getSubscriptionPaymentStatus`, `sandboxConfirmSubscription`
    - `SubscriptionPaymentPage` (`/admin/subscription/pay`): invoice card with breakdown, SchoolPay merchant details, Telebirr & CBE selector, sandbox payment modal with real-time polling
    - `SubscriptionPaymentResultPage` (`/admin/subscription/payment/result`): confirmation receipt view, validity notice, back to dashboard
    - `AdminProfilePage`: subscription status card updated with "Pay Now" button when UNPAID or OVERDUE
    - `SuperAdminSubscriptionsPage`: added Revenue Overview card displaying This Month, All Time, and Pending collections
    - Routes added in `App.tsx`: `/admin/subscription/pay`, `/admin/subscription/payment/result`, `/admin/subscription/payment/sandbox`

- Step 2: Subscription Invoice Generation & History (COMPLETE)
  - Backend:
    - `SubscriptionInvoiceService`: professional A4 PDF tax invoice generation via OpenPDF (`SP-INV-%06d`). Strictly restricted to `PAID` subscriptions and verifies tenant isolation for school admins.
    - `SubscriptionPaymentController`:
      - `GET /api/admin/subscription/invoice/{subscriptionId}`: downloads PDF invoice for caller's school
      - `GET /api/admin/subscription/history`: returns subscriptions for caller's school ordered by year desc, month desc
    - `SubscriptionController`:
      - `GET /api/superadmin/subscriptions/{id}/invoice`: super admin downloads any school's invoice
      - `GET /api/superadmin/subscriptions/analytics/revenue`: returns 12-month revenue breakdown for requested year (defaults to current year)
    - `SubscriptionService.getRevenueByMonth(year)`: aggregates monthly revenue, paid/unpaid/overdue school counts
    - `MonthlyRevenueItem` DTO created
  - Frontend:
    - `src/api/subscription-payment.ts`: `MonthlyRevenueItem`, `downloadSubscriptionInvoice`, `getSubscriptionHistory`, `getRevenueAnalytics`
    - `SubscriptionHistoryPage` (`/admin/subscription/history`): full subscription history table with status badges (PAID, UNPAID, OVERDUE), invoice download for settled payments, and "Pay Now" button for outstanding items
    - `AdminLayout`: added "Billing" link in sidebar strictly for `SCHOOL_ADMIN`
    - `AdminProfilePage`: added "View History" button in subscription card next to "Pay Now"
    - `SuperAdminSubscriptionsPage`: added Recharts monthly revenue bar chart with year switcher (`← {year} →`) and row-level "Invoice ↓" download buttons
    - Registered `/admin/subscription/history` route in `App.tsx`

- Step 3: Trial Management & Phase 5 Completion (COMPLETE)
  - Backend:
    - `SubscriptionService`:
      - `startTrial(schoolId)`: resets `subscriptionEndDate` to 30 days from today, sets `subscriptionStatus = "TRIAL"`, dispatches welcome notification, returns `SchoolResponse`
      - `getTrialStatus(schoolId)`: returns `TrialStatusResponse` with `daysRemaining`, `isExpired`, and custom status message. Returns null if school is not `TRIAL`.
      - `convertTrialToPaid(schoolId, subscriptionId)`: logs trial-to-paid conversion event when subscription payment is confirmed.
    - `SubscriptionPaymentService`: automatically triggers `convertTrialToPaid` upon successful subscription payment confirmation.
    - DTO: `TrialStatusResponse` (`schoolId`, `schoolName`, `trialEndDate`, `daysRemaining`, `isExpired`, `message`)
    - Endpoints:
      - `GET /api/admin/trial/status`: returns trial status for logged-in school admin
      - `POST /api/superadmin/schools/{schoolId}/start-trial`: super admin manually starts or resets trial for a school
  - Frontend:
    - `src/api/subscriptions.ts`: added `TrialStatusResponse`, `getTrialStatus()`, `startSchoolTrial(schoolId)`
    - `TrialBanner` (`src/components/admin/TrialBanner.tsx`):
      - Top banner for schools in TRIAL status
      - Urgent state (amber, ≤ 7 days remaining)
      - Expired state (red, isExpired = true) with "Subscribe Now" button
      - Rendered in `AdminLayout` strictly for `SCHOOL_ADMIN` (never for `SUPER_ADMIN`)
      - Automatically disappears after subscription payment via query invalidation
    - `AdminDashboardPage`: Subscription widget at the bottom showing billing period, status badge, and direct payment link for unpaid/overdue subscriptions
    - `SuperAdminSchoolsPage`:
      - Tabs: All | Active | Trial | Inactive
      - Trial schools display days remaining badge (amber / red expired)
      - "Restart Trial" action for inactive schools and "Reset 30 Days" for trial schools
  - Verification:
    - All backend unit and integration tests passing (`mvn test`)
    - TypeScript compilation zero errors (`npm run build`)
    - End-to-end API verification confirmed via PowerShell

---

## Phase 6: Reports & Analytics
- Step 1: Advanced Analytics Dashboard (COMPLETE)
  - Backend:
    - DTOs created:
      - `SchoolAnalyticsResponse`: KPIs (collectionRateThisMonth, totalStudentsPaidThisMonth, totalCollectedThisMonth, totalCollectedThisYear, totalPaymentsThisYear), monthlyTrend, feeTypeBreakdown, methodBreakdown, topUnpaidStudents, peakPaymentDays
      - `MonthlyCollectionData`: month, monthName, totalCollected, paymentCount, studentsPaid, collectionRate
      - `FeeTypeBreakdown`: feeTypeName, feeTypeCategory, totalCollected, paymentCount, percentage
      - `PaymentMethodBreakdown`: method (CASH, TELEBIRR, CBE), count, totalAmount, percentage
      - `OutstandingStudentSummary`: studentId, studentName, grade, totalOutstanding, unpaidFeesCount
      - `PeakDayData`: dayOfMonth, paymentCount, totalAmount
      - `SystemAnalyticsResponse`: totalSchools, totalStudents, totalPaymentsThisYear, totalVolumeThisYear, totalRevenueThisYear, systemMonthlyTrend, topSchools, activeSchoolsCount, trialSchoolsCount
      - `SchoolPerformanceData`: schoolId, schoolName, totalStudents, totalCollectedThisYear, collectionRate, subscriptionStatus
    - `PaymentRepository`: added `findBySchoolIdAndYear(schoolId, year)` and `findByYear(year)`
    - `AnalyticsService`:
      - `getSchoolAnalytics(schoolId, year)`: computes collection rate for month/year, 12-month trend with 0-value defaults, fee type breakdown summing to 100%, payment method breakdown omitting 0-payment methods, top 5 unpaid students this month, and peak payment days (1-31).
      - `getSystemAnalytics(year)`: computes multi-tenant KPIs, system-wide monthly volume trend, school rankings by volume, active/trial counts.
    - Endpoints:
      - `GET /api/admin/analytics?year={year}` in `AdminController`
      - `GET /api/superadmin/analytics?year={year}` in `SuperAdminController`
  - Frontend:
    - `src/api/analytics.ts`: exported `getSchoolAnalytics(year)` and `getSystemAnalytics(year)` with strict TypeScript interfaces
    - `AdminAnalyticsPage` (`/admin/analytics`):
      - Year switcher: `← {year-1} [{year}] {year+1} →`
      - 4 KPI cards: Collection Rate, Students Paid, Collected This Month, Full Year Total
      - Recharts AreaChart: 12-month collection progression with formatted ETB tooltips
      - Fee type breakdown progress bars (Grade tuition, Bus fee, etc.)
      - Payment method breakdown (Cash, Telebirr, CBE Birr) with colored indicators and percentage bars
      - Outstanding students table with direct "Remind" action
      - Peak payment days distribution bar chart
    - `SuperAdminAnalyticsPage` (`/superadmin/analytics`):
      - System KPIs: Total Schools, Enrolled Students, Processed Volume, SaaS Subscription Revenue
      - Platform-wide monthly payment volume AreaChart
      - Top performing schools ranked by collection volume with collection progress bars
      - Institutional status breakdown (Active, Trial, Inactive)
    - Navigation & Routes:
      - `AdminLayout`: added "Analytics" link for both School Admin and Super Admin
      - `App.tsx`: registered `/admin/analytics` and `/superadmin/analytics` routes
  - Verification:
    - Backend REST API verified via PowerShell for both school admin and super admin
    - `npm run build` completed with zero TypeScript errors
- Step 2: Advanced Reporting & Data Exports (COMPLETE)
  - Backend:
    - `PdfReportBuilder` (`com.schoolpay.util.PdfReportBuilder`): OpenPDF component with navy header band, alternating row data tables, total rows, standard palette (NAVY, BLUE, LIGHT_BLUE, GRAY, ACCENT), and typography helpers.
    - `ReportService`:
      - `generateAnnualReport(schoolId, year, format)`:
        - Excel (3 sheets): "All Payments" (detailed transactions), "Monthly Summary" (subtotals per month across all 12 months), "Fee Type Summary" (subtotals per fee type).
        - PDF: Header band with school name & year, monthly collection breakdown table, grand total, and fee type summary table.
      - `generateStudentLedger(studentId, schoolId, format)`:
        - Verifies student belongs to school (`findByIdAndSchoolId` multi-tenant check).
        - Excel (2 sheets): "Payment History" (all payments), "Summary" (lifetime subtotal per fee type and total paid).
        - PDF: Student/parent profile header, detailed payment history table, lifetime balance statement.
      - `generateOutstandingFeesReport(schoolId, month, year, format)`:
        - Cross-references active students with active fee types (respecting bus enrolled flag) and month payments.
        - Excel (1 sheet): Student Name, Grade, Parent Name, Parent Phone, Fee Type, Amount Due, Status.
        - PDF: Header, summary banner with total count and outstanding amount, and student phone call follow-up table.
      - `generateFeeCollectionSummary(schoolId, month, year, format)`:
        - Executive management report for school directors.
        - Excel (2 sheets): "Summary Stats" (rates per fee type), "Class Breakdown" (rates per grade).
        - PDF: 1-page executive summary with 4 KPI boxes (Students, Expected, Collected, Collection Rate %), fee breakdown table, and class performance table.
    - `AdminController`:
      - `GET /api/admin/reports/annual?year={year}&format={xlsx|pdf}`
      - `GET /api/admin/reports/student/{studentId}?format={xlsx|pdf}`
      - `GET /api/admin/reports/outstanding?month={month}&year={year}&format={xlsx|pdf}`
      - `GET /api/admin/reports/fee-summary?month={month}&year={year}&format={xlsx|pdf}`
      - Includes proper Content-Type headers (`application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` and `application/pdf`) and attachment Content-Disposition filenames.
  - Frontend:
    - `src/api/payments.ts`: Added `triggerDownload`, `downloadAnnualReport`, `downloadStudentLedger`, `downloadOutstandingReport`, `downloadFeeSummary`, refactored `downloadMonthlyReport`.
    - `AdminReportsPage` (`/admin/reports`): Dedicated reports page with 3 card sections: Annual Reports (year selector), Monthly Reports (month & year selectors), Student Reports (student selector dropdown). Each report has Excel (.xlsx) and PDF download buttons with per-button loading spinners and toast notifications.
    - `AdminLayout`: Added "Reports" link to sidebar for School Admin.
    - `App.tsx`: Registered `/admin/reports` route.
    - `AdminPaymentsPage`: Replaced single Export Report button with dropdown (Excel Report, Outstanding PDF, Summary PDF).
    - `AdminStudentsPage`: Added `📋` ledger download button next to each student row.
  - Verification:
    - All 4 report types downloaded and verified via PowerShell for both Excel (.xlsx) and PDF.
    - `npm run build` compiles with zero TypeScript errors.
- Step 3: Scheduled Reports, Super Admin Reports & Phase 6 Completion (COMPLETE)
  - Backend:
    - `ScheduledTasks.generateMonthlyReports()`:
      - Runs on 1st of every month at 7:00 AM Ethiopia time (`0 0 4 1 * *` UTC).
      - Checks active and trial schools, generates in-app notifications for admins, and sends SMS notifications.
    - `SchoolRepository`: Added `findBySubscriptionStatusIn(List<String> statuses)`.
    - `ReportConfig`: Added `@ConfigurationProperties(prefix = "reports")` for `reports.auto-generate`, `reports.notify-admins`, `reports.default-format`.
    - `PaymentRepository`: Added `findByMonthAndYear(month, year)`.
    - `ReportService`:
      - `generateSystemSummary(month, year, format)`:
        - Excel (2 sheets): "All Payments" across all schools and "School Summary" school-by-school collection stats.
        - PDF: 1-page executive summary with KPI grid, Top 3 schools by volume, Bottom 3 schools by collection rate.
      - `generateRevenueReport(year, format)`:
        - Only includes PAID subscriptions (revenue rule).
        - Excel (2 sheets): "All Subscriptions" invoice log and "Monthly Totals" progression.
        - PDF: Executive revenue breakdown, monthly table, and average per school.
      - `generateSchoolsPerformanceReport(month, year, format)`:
        - Excel (1 sheet): School ranking sorted by collection rate descending (`DESC`), showing student counts, paid/unpaid, and rates.
    - `SuperAdminController`:
      - `GET /api/superadmin/reports/system-summary?month={month}&year={year}&format={xlsx|pdf}`
      - `GET /api/superadmin/reports/revenue?year={year}&format={xlsx|pdf}`
      - `GET /api/superadmin/reports/schools-performance?month={month}&year={year}&format={xlsx}`
  - Frontend:
    - `src/api/payments.ts`: Exported `downloadSystemSummary`, `downloadRevenueReport`, and `downloadSchoolsPerformance`.
    - `SuperAdminReportsPage` (`/superadmin/reports`): Dedicated super admin reports hub with Month/Year filters, System Payment Summary (Excel & PDF), School Performance Report (Excel), and Annual Revenue Report (Excel & PDF) with per-button loading states.
    - `AdminLayout`: Added "Reports" navigation link for Super Admin.
    - `App.tsx`: Registered `/superadmin/reports` route.
  - Verification:
    - Verified all 4 super admin report downloads via PowerShell (System summary Excel/PDF, Revenue Excel/PDF, Schools performance Excel).
    - Verified existing school admin report endpoints continue working.
    - All 38 backend unit and integration tests passing (`mvnw test`).
    - Frontend production bundle build (`npm run build`) passing with zero TypeScript errors.

## Phase 7: Security Hardening & Polish
- Step 1: JWT Refresh Tokens & Silent Refresh (COMPLETE)
  - Backend:
    - `RefreshToken` entity with rotation tracking (`replaced_by_token`), user phone/role/id/schoolId, `expires_at`, `is_revoked`.
    - `RefreshTokenRepository`: `findByToken`, `findByUserPhoneAndIsRevokedFalse`, `@Transactional @Modifying deleteByExpiresAtBefore`, `@Transactional @Modifying revokeAllByUserPhone`.
    - Configured short-lived access tokens (15 minutes = 900,000ms) and long-lived refresh tokens (7 days = 604,800,000ms) across `application.properties`, `application-h2.properties`, and test properties.
    - `JwtUtil.generateRefreshToken()`: cryptographic random 64-byte URL-safe string generation.
    - `RefreshTokenService`: `createRefreshToken` (revokes existing active sessions), `validateRefreshToken` (validates expiry and detects token reuse, revoking all user sessions upon reuse), `rotateRefreshToken` (revokes old token, links to new, issues new access + refresh pair), `revokeAllForUser`.
    - `TokenPair` DTO: returns `accessToken` and `refreshToken`.
    - `AuthResponse` and `ParentAuthResponse` updated with `refreshToken` field.
    - `AuthService.loginAdmin()` updated to issue refresh token alongside access token.
    - `ParentAuthService.loginParent()` & `registerParent()` updated to issue refresh token.
    - `AuthController`:
      - `POST /api/auth/refresh`: public endpoint to validate and rotate refresh token, returning fresh access and refresh tokens.
      - `POST /api/auth/logout`: authenticated endpoint to revoke active refresh token in database.
    - `SecurityConfig`: permitted `POST /api/auth/refresh` without auth; required authentication for `POST /api/auth/logout`.
    - `ScheduledTasks.cleanupExpiredTokens()`: scheduled daily at 02:00 UTC (`0 0 2 * * *`).
    - Added comprehensive unit tests in `RefreshTokenServiceTest` and `JwtUtilTest`. Total backend test count: 45 tests, 100% passing.
  - Frontend:
    - `src/types/index.ts`: added `refreshToken` to `AuthResponse` and `ParentAuthResponse`.
    - `src/api/client.ts`: silent token refresh with request queuing on 401 using `POST /api/auth/refresh`; avoids refresh loops on login/refresh calls; forces cleanup and redirection to `/login` if refresh fails or no refresh token exists.
    - `src/store/authStore.ts`: updated `login` to store `schoolpay_refresh_token`; updated `logout` to notify `/api/auth/logout` server-side and purge local storage; updated `initializeFromStorage`.
    - `npm run build`: verified clean compilation with zero TypeScript errors.
- Step 2: Rate Limiting & Brute Force Protection (COMPLETE)
  - Backend:
    - Added `bucket4j-core` (7.6.0) dependency.
    - `RateLimitConfig`: `@ConfigurationProperties(prefix = "rate-limit")` with configurable thresholds for `login` (5 req / 15 min), `api` (100 req / 1 min), and `refresh` (10 req / 1 min).
    - `LoginAttempt` entity: persists login attempts with `identifier` (phone/IP), `attemptType` (ADMIN, PARENT, REFRESH), `success`, `ipAddress`, and `attemptedAt`.
    - `LoginAttemptRepository`: `countFailedAttempts` within configurable window, `deleteByAttemptedAtBefore`, and `findByIdentifierOrderByAttemptedAtDesc`.
    - `RateLimitService`:
      - Token bucket checks for login (`checkLoginRateLimit`), general API (`checkApiRateLimit`), and token refresh (`checkRefreshRateLimit`).
      - Account lockout check (`checkAccountLocked`) backed by DB queries over the configured window.
      - Never exposes attempt counts in failure messages.
      - Automatic daily cleanup of buckets and old attempt logs.
    - `RateLimitFilter`: `@Order(1)` OncePerRequestFilter protecting non-public API endpoints by client IP, returning HTTP 429 when rate limit is exceeded.
    - `AuthController`: Injected `RateLimitService`, extracted client IP (respecting `X-Forwarded-For`), applied rate limits to `/login`, `/parent-login`, `/parent-register`, and `/refresh`.
    - `GlobalExceptionHandler`: Formats all rate limit and account lockout errors as HTTP 429 Too Many Requests with standard `ApiResponse`.
    - `ScheduledTasks`: Added daily `cleanupLoginAttempts()` task at 03:00 UTC (`0 0 3 * * *`).
    - Added comprehensive unit tests in `RateLimitServiceTest`. Backend test suite: 51 tests, 100% passing.
  - Frontend:
    - `client.ts`: Intercepts HTTP 429 responses and marks error with `isRateLimited: true` without retrying.
    - `LoginPage.tsx`: Updated error catching and styling to display dedicated orange banner with hourglass icon (`⏳`) when rate limited (HTTP 429).
    - `npm run build`: verified clean compilation with zero TypeScript errors.
- Step 3: Audit Logging (COMPLETE)
  - Backend:
    - Added `@EnableAsync` to `SchoolpayApplication.java`.
    - `AuditLog` entity: persists immutable audit records without extending `BaseEntity` (`loggedAt` initialized via `@PrePersist`). Fields: `actorPhone`, `actorRole`, `actorId`, `schoolId`, `action`, `resourceType`, `resourceId`, `beforeState` (TEXT JSON), `afterState` (TEXT JSON), `ipAddress`, `userAgent`, `description`, `success`, `errorMessage`, `loggedAt`. Audit logs are strictly immutable once written — no update/delete endpoints.
    - `AuditLogRepository`: includes `findTop50BySchoolIdOrderByLoggedAtDesc`, `findByActorPhoneOrderByLoggedAtDesc`, `findByResourceTypeAndResourceId`, `findTop100ByOrderByLoggedAtDesc`, `findBySchoolAndDateRange`.
    - `AuditLogService`:
      - Core `@Async` method `log(...)`: asynchronous, fire-and-forget; catches exceptions and logs ERROR to prevent breaking the main request thread. Serializes states to JSON via `ObjectMapper`.
      - Convenience helper methods: `logPayment()`, `logStudentAction()`, `logAuthEvent()`, `logAdminAction()`.
      - Query methods: `getSchoolAuditLogs(schoolId)` (last 50), `getAllAuditLogs()` (last 100 for super admin), `getResourceHistory(type, id)` (payment disputes).
      - Server-side relative time calculation via `getTimeAgo(loggedAt)` ("Just now", "Xm ago", "Xh ago", "Xd ago").
    - Wired audit logging across key system events:
      - `PaymentService.recordCashPayment()` → `PAYMENT_RECORDED`
      - `AuthService.loginAdmin()` → `LOGIN_SUCCESS` / `LOGIN_FAILED`
      - `ParentAuthService.loginParent()` → `LOGIN_SUCCESS` / `LOGIN_FAILED`
      - `AuthController.logout()` → `LOGOUT`
      - `StudentService.createStudent()` → `STUDENT_CREATED`
      - `StudentService.deactivateStudent()` → `STUDENT_DEACTIVATED` (capturing before and after JSON states)
      - `AdminService.changePassword()` → `PASSWORD_CHANGED`
      - `SuperAdminController.createSchool()` → `SCHOOL_CREATED`
      - `SuperAdminController.createAdmin()` → `ADMIN_CREATED`
    - Endpoints:
      - `GET /api/admin/audit-logs`: retrieves top 50 school audit logs.
      - `GET /api/admin/audit-logs/payment/{paymentId}`: dispute resolution audit trail for payment.
      - `GET /api/superadmin/audit-logs`: retrieves top 100 system-wide audit logs across all schools.
    - Added unit tests in `AuditLogServiceTest`. Backend test suite: 55 tests, 100% passing.
  - Frontend:
    - `src/api/audit.ts`: typed client methods `getAuditLogs`, `getSuperAdminAuditLogs`, `getPaymentAuditLogs`.
    - `AuditLogPage.tsx` (`/admin/audit-logs`): School admin audit viewer with 30s auto-refresh (`refetchInterval: 30000`), resource filtering (`PAYMENT`, `STUDENT`, `FEE_TYPE`, `ADMIN`, `AUTH`, `REPORT`), search filter, visual badges (green ✓, red ✗, colored resource chips), relative timestamps (`timeAgo`).
    - `SuperAdminAuditPage.tsx` (`/superadmin/audit-logs`): Global system-wide audit log page with school identifier tag.
    - `AdminLayout.tsx`: Added "Audit Log" navigation links to both School Admin and Super Admin sidebars.
    - `npm run build`: verified clean compilation with zero TypeScript errors.
- Step 4: Input Sanitization & Security Headers (COMPLETE)
  - Backend:
    - Added `org.jsoup:jsoup:1.17.2` for HTML/XSS sanitization.
    - `InputSanitizer.java` utility:
      - `sanitizeText(input)`: strips HTML and script tags using Jsoup Safelist.none(), normalizes whitespace.
      - `sanitizePhone(phone)`: strictly validates Ethiopian formats (`09XXXXXXXX`, `07XXXXXXXX`, `+2519XXXXXXXX`, `+2517XXXXXXXX`), rejecting non-conforming characters and SQL injection payloads with `IllegalArgumentException`.
      - `sanitizeName(name)`: allows letters, spaces, apostrophes, hyphens, and dots (2-100 characters); rejects numbers and script payloads.
      - `sanitizeGrade(grade)`: validates grade length <= 20 and strips tags.
      - `sanitizeAmount(amount)`: validates positive value, cap of 100,000 ETB, rounds to 2 decimal places with `HALF_UP`.
      - `sanitizeNotes(notes)`: strips tags and caps length at 500 characters.
      - `validateYear(year)`: enforces 2020 <= year <= currentYear + 1.
      - `validateMonth(month)`: enforces 1 <= month <= 12.
    - Applied input sanitization and validation across core services:
      - `StudentService.createStudent()`: sanitizes `fullName`, `grade`, `parentName`, `parentPhone`.
      - `FeeTypeService.createFeeType()`: sanitizes `name`, `amount`, validates academic year.
      - `AuthService.loginAdmin()`: sanitizes `phone`.
      - `ParentAuthService.registerParent()`: sanitizes `name`, `phone`, validates 4-digit PIN.
      - `PaymentService.recordCashPayment()`: validates `month` and `year`.
      - `SchoolService.createSchool()`: sanitizes `name`, `address`, `phone`.
    - `SecurityConfig.java`: configured security headers DSL:
      - Clickjacking protection: `.frameOptions(frame -> frame.deny())`.
      - Content Security Policy (CSP): restricts default, script, style, image, font, and connect sources.
      - HSTS: 1 year (`maxAgeInSeconds(31536000)`), includes subdomains.
      - MIME sniffing: `.contentTypeOptions(Customizer.withDefaults())`.
      - Referrer policy: `STRICT_ORIGIN_WHEN_CROSS_ORIGIN`.
    - `PermissionsPolicyFilter.java`: `@Component @Order(2) OncePerRequestFilter` setting:
      - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=()`
      - `X-Content-Type-Options: nosniff`
      - `X-Frame-Options: DENY`
      - `Cache-Control: no-store, no-cache, must-revalidate`
    - SQL injection audit: audited all JPA repositories (`PaymentRepository`, `AuditLogRepository`, `NotificationRepository`, `SubscriptionRepository`, `RefreshTokenRepository`, `LoginAttemptRepository`) confirming 100% parameterized queries using `@Param` and 0 string concatenations.
    - `SqlInjectionAuditTest.java`: automated verification of input sanitization, phone validation, amount validation, year validation. Total backend tests: 60 tests, 100% passing.
  - Frontend:
    - `index.html`: added security and cache control meta tags (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cache-Control: no-store, no-cache`).
    - `Input.tsx`: added client-side validation helpers `validateEthiopianPhone`, `validateAmount`, and `validateName`.
    - Integrated client-side validation across form pages:
      - `AdminStudentsPage.tsx` (`parentPhone`, `fullName`, `parentName`)
      - `LoginPage.tsx` (`phone`)
      - `AdminFeesPage.tsx` (`amount`)
      - `SuperAdminSchoolsPage.tsx` (`phone`, `name`)
    - `npm run build`: verified clean compilation with zero TypeScript errors.
  - Verification:
    - End-to-end API tests verified via PowerShell:
      - Security headers present on responses (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, `Permissions-Policy`, `CSP`).
      - Malicious `<script>` tags in student creation stripped cleanly or rejected.
      - SQL injection payloads in phone field rejected with HTTP 400.
      - Negative fee amounts rejected with HTTP 400.
- Step 5: HTTPS, OWASP Checklist & Phase 7 Complete (COMPLETE)
  - Backend:
    - HTTPS enforcement configuration:
      - Added SSL properties to `application.properties` (`server.ssl.enabled=${SSL_ENABLED:false}`, keystore configs, `security.require-ssl=${REQUIRE_SSL:false}`).
      - `HttpsConfig.java`: `@ConditionalOnProperty(name = "security.require-ssl", havingValue = "true")` configuring Tomcat connector redirecting HTTP (8080) to HTTPS (8443). SSL disabled by default for dev; SSL termination happens at reverse proxy (Nginx) in production.
    - CORS hardening:
      - `CorsConfig.java`: `corsConfigurationSource` configured with allowed origins from `app.cors.allowed-origins` / `APP_CORS_ALLOWED_ORIGINS` env var, with localhost / 127.0.0.1 patterns for development.
      - Explicit allowed methods: GET, POST, PUT, DELETE, OPTIONS, PATCH.
      - Explicit allowed headers: Authorization, Content-Type, Accept, Origin, X-Requested-With, X-Forwarded-For.
      - Exposed headers: Content-Disposition, X-Rate-Limit-Remaining.
      - Credentials allowed: true; maxAge: 3600L.
    - Sensitive data masking:
      - `LogMasker.java`: component providing `maskPhone` (`091****003`), `maskToken` (`eyJ****...`), `maskAmount` (`ETB ...`), `maskIp` (`192.168.*.***`).
      - Updated `AuthService.java`: `log.info("Login attempt for: {}", logMasker.maskPhone(phone))`.
      - Updated `RefreshTokenService.java`: `log.info("Refresh token created for: {}", logMasker.maskPhone(phone))` and masked token reuse warning.
      - Updated `NotificationService.java`: masked phone numbers across single SMS, bulk reminders, and opt-out notifications (`log.info("SMS [{}] {} — To: {} | Length: {} chars", type, sandboxMode ? "SANDBOX" : "SENT", logMasker.maskPhone(formattedPhone), message.length())`).
      - Updated `RateLimitService.java`: `log.warn("Account locked: {}", logMasker.maskPhone(phone))`.
    - OWASP Top 10 verification:
      - `OwaspComplianceTest.java`: integration tests verifying A01 (Broken Access Control), A02 (Cryptographic Failures with BCrypt), A03 (SQL Injection blocked with 400), A04 (Insecure Design / Rate Limiting), A05 (Security Misconfiguration / Security Headers), A07 (Auth Failures / JWT required), A09 (Security Logging).
      - `SecuritySummary.java`: central reference document summarizing all authentication, authorization, rate limiting, input validation, headers, audit logging, and data protection choices.
    - Test Suite:
      - Added `junit-platform-suite` to `pom.xml`.
      - Created `SecurityTestSuite.java` running `SqlInjectionAuditTest`, `OwaspComplianceTest`, `RefreshTokenServiceTest`, `RateLimitServiceTest`, and `AuditLogServiceTest`.
      - Added `testAuditLogNeverThrows()` to `AuditLogServiceTest.java`.
      - Total backend tests: 68 tests, 100% passing.
  - Frontend:
    - `npm run build`: verified clean compilation with zero TypeScript errors.
  - Verification:
    - Backend running on port 8080 tested via PowerShell and curl:
      - Masked phone logging verified: `Login attempt for: 091****003`.
      - Preflight OPTIONS returns 200 with CORS headers (`Access-Control-Allow-Origin: http://localhost:5173`, exposed headers, credentials true).
      - Security headers verified on `/api/health`: `Permissions-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cache-Control: no-store, no-cache, must-revalidate`, `Content-Security-Policy`, `Referrer-Policy: strict-origin-when-cross-origin`.
      - Silent token refresh, rate limiting, and audit logging verified operational.

---

## Phase 7: COMPLETE (All 5 Steps)
- Step 1: JWT refresh tokens with rotation and reuse detection ✅
- Step 2: Rate limiting and brute force protection (Token Bucket + DB lockout) ✅
- Step 3: Audit logging with async writes and immutable records ✅
- Step 4: Input sanitization (Jsoup) and security headers (CSP, HSTS, Permissions-Policy) ✅
- Step 5: HTTPS enforcement, CORS hardening, log masking, OWASP Top 10 compliance ✅

### OWASP Top 10 Status Summary:
- **A01: Broken Access Control** — MITIGATED: Multi-tenant isolation via JWT school_id, TenantContext ThreadLocal, subscription enforcement on write operations.
- **A02: Cryptographic Failures** — MITIGATED: BCrypt strength 10 for passwords/PINs, JWT HS256, cryptographically secure 64-byte refresh tokens, sensitive data masked in logs.
- **A03: Injection** — MITIGATED: 100% JPA parameterized queries with `@Param`, Jsoup HTML stripping, regex validation for phone/names/amounts.
- **A04: Insecure Design** — MITIGATED: Multi-tier token bucket rate limiting (login, API, refresh), DB-backed lockout window, subscription grace periods.
- **A05: Security Misconfiguration** — MITIGATED: Strict CSP, HSTS (1 year), X-Frame-Options (DENY), nosniff, Permissions-Policy, strict CORS by environment.
- **A06: Vulnerable and Outdated Components** — MONITORED: Modern dependencies (Spring Boot 3.5.x, React 18, Vite), regular vulnerability scanning.
- **A07: Identification and Authentication Failures** — MITIGATED: 15-min JWT access tokens, 7-day refresh tokens with rotation, token reuse detection with full revocation, account lockout after 5 failures.
- **A08: Software and Data Integrity Failures** — PARTIAL: Monorepo build verified; CI/CD pipeline scheduled for Phase 8.
- **A09: Security Logging and Monitoring Failures** — MITIGATED: Asynchronous audit logging capturing actor, action, IP, before/after JSON states; phone masking in console logs.
- **A10: Server-Side Request Forgery (SSRF)** — LOW RISK: No external user-supplied URLs fetched; webhooks validated against fixed paths.

---

## Phase 8: DevOps & Deployment — COMPLETE
- Step 1: Dockerize the Application (COMPLETE)
  - Backend:
    - Multi-stage Dockerfile (`backend/Dockerfile`): OpenJDK 17 build stage (`eclipse-temurin:17-jdk-alpine`) with maven caching + lightweight JRE runtime stage (`eclipse-temurin:17-jre-alpine`).
    - Dedicated non-root user `schoolpay:schoolpay`.
    - JVM container flags: `-XX:+UseContainerSupport`, `-XX:MaxRAMPercentage=75.0`, `-Djava.security.egd=file:/dev/./urandom`.
    - Healthcheck endpoint on `http://localhost:8080/api/health`.
    - `.dockerignore` ignoring `target/`, local env files, and logs.
  - Frontend:
    - Multi-stage Dockerfile (`frontend/Dockerfile`): Node.js 20 build stage (`node:20-alpine`) using `npm ci --frozen-lockfile` + Nginx Alpine runtime (`nginx:alpine`).
    - Build-time configurable `ARG VITE_API_BASE_URL` with `ENV VITE_API_BASE_URL`.
    - Production `nginx.conf`: Gzip compression, strict security headers (X-Frame-Options DENY, nosniff, Referrer-Policy, Cache-Control), SPA history routing fallback to `index.html`, immutable caching for static assets, no-cache for `/sw.js`, and `/health` probe endpoint.
    - `.dockerignore` ignoring `node_modules/`, `dist/`, local env files, and logs.
  - Orchestration & Reverse Proxy:
    - `docker-compose.yml`: Development stack running backend + frontend connected via `schoolpay-network` bridge, with healthcheck dependency waiting for backend readiness.
    - `.env.docker.example`: Clean template committed with required environment variable placeholders.
    - `docker-compose.prod.yml`: Production stack with backend, frontend, and external Nginx reverse proxy service. Includes log rotation (`json-file`, max 10MB x 3).
    - `nginx/nginx.prod.conf`: SSL termination, HTTP->HTTPS redirection, upstream load routing, rate limiting zones (`api` at 10 req/s, `login` at 1 req/s burst 5).
  - Scripts:
    - Cross-platform build & run scripts (`scripts/build.sh`, `scripts/run-dev.sh`, `scripts/run-prod.sh`, plus PowerShell `.ps1` helpers).
  - Security & Git:
    - `.gitignore` updated to strictly ignore `.env.docker`, `.env.production`, `.env.staging`, `nginx/ssl/`, and compose overrides.
- Step 2: Environment profiles & CI/CD Pipelines (COMPLETE)
  - Environment Profiles:
    - `application-dev.properties`: verbose debug logging (`com.schoolpay=DEBUG`, `hibernate.format_sql=true`), relaxed rate limits (20 login, 500 api/min), sandboxed Telebirr/CBE/Africa's Talking, disabled report admin notifications.
    - `application-staging.properties`: INFO logging, production rate limits (5 login/15m, 100 api/1m), sandboxed payment/SMS providers, enabled report notifications.
    - `application-prod.properties`: minimal logging (`WARN`/`ERROR`), strict rate limits, production payment/SMS gateways configurable via env vars, HikariCP pool tuned (max pool 10, min idle 2, timeouts configured).
    - `docker-compose.yml`: updated backend with `SPRING_PROFILES_ACTIVE=dev`.
    - `docker-compose.prod.yml`: updated backend with `SPRING_PROFILES_ACTIVE=prod`.
  - CI/CD Pipelines:
    - `.github/workflows/ci.yml`: runs on pushes to `main`, `develop`, `feature/**` and PRs to `main`. Four jobs: `backend-test` (Java 17, H2 test profile, surefire upload, JAR packaging), `frontend-test` (Node 20, npm ci, tsc --noEmit strict check, vite build), `docker-build` (builds backend and frontend Docker images with GHA cache), `security-scan` (OWASP dependency check with suppression.xml).
    - `.github/workflows/cd.yml`: runs on pushes to `main` and `workflow_dispatch`. Docker Hub authentication, tags `:latest` and `:${{ github.sha }}`, SSH deploy to DigitalOcean droplet, zero-downtime rolling restart, health check probe verification, Slack/console notifications.
  - Security & Governance:
    - `suppression.xml`: OWASP dependency check false positive configuration.
    - `backend/pom.xml`: added `org.owasp:dependency-check-maven:9.0.9`.
    - `docs/github-secrets.md`: documented all required secrets (Docker Hub, DigitalOcean SSH, API URLs) and branch protection policies for `main`.
    - `docs/cicd.md`: architectural documentation of CI/CD pipelines and branching model.
- Step 3: Deploy to DigitalOcean (COMPLETE)
  - Droplet provisioning script (`scripts/setup-droplet.sh`): Ubuntu 22.04, Docker, Docker Compose, non-root user `schoolpay`, Nginx, Certbot, fail2ban SSH protection, UFW firewall (22, 80, 443), logrotate (14-day rotation).
  - Environment Template (`scripts/env.production.template`): Complete production env vars for Supabase, JWT, Africa's Talking, Telebirr/CBE, merchant phone, CORS, Spring profile.
  - Production Compose (`docker-compose.prod.yml`): Configured for Docker Hub images `${DOCKER_USERNAME:-melke41}/schoolpay-*`, healthcheck probe, bridge network, json-file log rotation.
  - Nginx Configuration (`nginx/schoolpay.conf`): SSL termination (Let's Encrypt), HTTP->HTTPS redirect, rate limiting (10r/s API, 1r/s login), upstream reverse proxy to backend (8080) and frontend (3000), security headers (HSTS, DENY, nosniff), static asset caching, health probe.
  - SSL Automation (`scripts/setup-ssl.sh`): Certbot standalone certificate issuance, Nginx vhost linking, cron auto-renewal.
  - Deployment Documentation (`docs/deployment-guide.md`): Step-by-step droplet setup, DNS mapping, deployment, SSL configuration, GitHub secrets, monitoring, and zero-downtime rollback procedures.
  - Health Monitoring & Auto-recovery (`scripts/monitor.sh`): 5-minute cron health monitoring script with auto-restart fallback on failure.
- Step 4: Deploy frontend to Vercel & Production DB (COMPLETE)
  - Vercel Configuration (`frontend/vercel.json`): SPA routing fallback to index.html, immutable asset caching, PWA service worker no-cache headers, security headers (X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy).
  - Environment Configuration: `frontend/.env.production` (`https://api.schoolpay.et/api`) and `frontend/.env.staging` (`https://staging-api.schoolpay.et/api`) committed with public API URLs.
  - Frontend Build Scripts (`frontend/package.json`): added `type-check` script (`tsc --noEmit`), verified `tsc -b && vite build`.
  - API Client (`frontend/src/api/client.ts`): environment-aware `BASE_URL` falling back to localhost, 15s timeout configured for long-running report exports.
  - GitHub Actions CD (`.github/workflows/cd.yml`): added `deploy-frontend-vercel` job triggered on `main` branch pushes using `amondnet/vercel-action@v25`.
  - GitHub Secrets Guide (`docs/github-secrets.md`): added Vercel deployment secrets (`VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`).
  - Vercel Deployment Documentation (`docs/deployment-guide.md`): detailed setup for Vercel CLI, GitHub integration, custom domain DNS, and architecture comparison (Vercel vs DO).
  - Database Migration Checklist (`scripts/db-migration-checklist.md`): 15 table verification queries, 9 production performance indexes (payments, students, audit logs, refresh tokens, notifications, login attempts), seed data checks, rollback strategy.
  - Database Backup Automation (`scripts/backup-db.sh`): daily automated export of payments, schools, and students tables via `psql COPY`, tar.gz compression, 30-day retention cleanup.
  - Production Readiness Checklist (`docs/production-readiness.md`): comprehensive 8-category readiness audit (Security, Backend, Frontend, Database, Payments, Notifications, Operations, Business).
- Step 5: Monitoring, metrics, health endpoints (COMPLETE)
  - Spring Boot Actuator (`backend/pom.xml`, `application.properties`, `application-prod.properties`): Actuator endpoints `/actuator/health` (public) and restricted endpoints (`SUPER_ADMIN`).
  - Enhanced Health Checks (`HealthController.java`, `HealthStatus.java`, `DetailedHealth.java`): public `/api/health` returning version and status UP; `/api/health/detailed` (SUPER_ADMIN) checking DB connectivity, connection pool, school count, and payments today across all schools.
  - Custom Micrometer Metrics (`SchoolPayMetrics.java`): safe non-throwing counters for total payments processed, login successes, login failures, and SMS sent wired into `PaymentService`, `TelebirrPaymentService`, `AuthService`, and `NotificationService`.
  - Super Admin Metrics Endpoint (`SuperAdminController.java`, `AppMetrics.java`): `/api/superadmin/metrics` returning application counters.
  - Uptime Monitoring Guide (`docs/monitoring-setup.md`): UptimeRobot / BetterUptime setup, alert escalation levels (Email, SMS, Call), and recovery playbooks for downtime, DB disconnects, and disk space.
  - Application Performance Monitoring (`scripts/perf-check.sh`): curl-based latency and status check script with alerting thresholds.
  - Super Admin Monitoring UI (`SuperAdminDashboardPage.tsx`, `monitoring.ts`): live System Status card displaying API status, Database status, session payments count, and today's total payments with 30s/60s polling.

---

## Phase 9: Multi-School Onboarding
- Step 1: Self-service school registration (COMPLETE)
  - Backend:
    - `SchoolRegistration` entity extending `BaseEntity` (`schoolName`, `schoolAddress`, `schoolPhone`, `schoolType`, `estimatedStudentCount`, `city`, `region`, `contactName`, `contactPhone`, `contactEmail`, `contactRole`, `status`, `rejectionReason`, `approvedAt`, `approvedByPhone`, `createdSchoolId`).
    - `SchoolRegistrationRepository`: status filtering, ordering desc, phone duplicate checks, pending count.
    - DTOs: `SchoolRegistrationRequest`, `SchoolRegistrationResponse`, `ReviewRegistrationRequest`.
    - `SchoolRegistrationService`:
      - Input sanitization (`InputSanitizer`) for text, names, and phone numbers.
      - Duplicate prevention across `schools`, `school_registrations`, and `admins` tables.
      - Automated registration confirmation SMS to applicant: `Ref: REG-{id}`.
      - Super admin in-app notification on new submissions.
      - Approval workflow (`@Transactional`): atomically creates `School` (TRIAL status, 30 days) and `Admin` (`SCHOOL_ADMIN` with `SP######` temp password), updates registration status, generates monthly subscription, dispatches approval SMS with credentials, and creates audit log (`SCHOOL_REGISTRATION_APPROVED`).
      - Rejection workflow: requires rejection reason, updates status to `REJECTED`, dispatches rejection SMS with reason, and logs audit event (`SCHOOL_REGISTRATION_REJECTED`).
    - `SchoolRegistrationController`:
      - `POST /api/register/school` (PUBLIC — permitted in `SecurityConfig`).
      - `GET /api/superadmin/registrations` (`SUPER_ADMIN`).
      - `GET /api/superadmin/registrations/pending` (`SUPER_ADMIN`).
      - `GET /api/superadmin/registrations/pending-count` (`SUPER_ADMIN`).
      - `GET /api/superadmin/registrations/{id}` (`SUPER_ADMIN`).
      - `PUT /api/superadmin/registrations/{id}/review` (`SUPER_ADMIN`).
    - Added unit test suite in `SchoolRegistrationServiceTest` (6 tests). Total backend test suite: 74 tests, 100% passing.
  - Frontend:
    - `src/api/registration.ts`: typed client methods (`submitSchoolRegistration`, `getPendingRegistrations`, `getAllRegistrations`, `getRegistrationById`, `reviewRegistration`, `getPendingRegistrationCount`).
    - `SchoolRegistrationPage.tsx` (`/register`): public self-service onboarding form with Ethiopian phone validation, school and contact sections, and success confirmation view showing reference code `REG-{id}` and next steps.
    - `SuperAdminRegistrationsPage.tsx` (`/superadmin/registrations`): super admin review portal with status filter tabs (Pending, All, Approved, Rejected), review modal with configurable trial days and monthly fee, and rejection reason input.
    - `AdminLayout.tsx`: added "Registrations" link to Super Admin sidebar with live pending registration count badge (`🔴`).
    - `LoginPage.tsx`: added "Register your school →" link leading to `/register`.
    - `App.tsx`: registered `/register` and `/superadmin/registrations` routes.
    - Verified production build (`npm run build`) passing with zero TypeScript errors.
- Step 2: School branding & logo upload — COMPLETE
    - Supabase Storage integration via `SupabaseConfig.java` & `FileStorageService.java` (`school-logos` bucket, 2MB max, JPEG/PNG/WebP/SVG validation, automated orphan file cleanup on logo replacement, dev fallback for placeholder keys).
    - `School.java` extended with `tagline` and `primaryColor` (hex validated `#RRGGBB`).
    - DTOs `SchoolBrandingRequest.java` and `SchoolBrandingResponse.java`.
    - `SchoolService.java`: `getSchoolBranding`, `updateSchoolBranding`, `uploadSchoolLogo`, `deleteSchoolLogo`, with audit logging (`SCHOOL_BRANDING_UPDATED`, `SCHOOL_LOGO_UPLOADED`, `SCHOOL_LOGO_DELETED`).
    - `AdminController.java`: endpoints `GET /api/admin/branding`, `PUT /api/admin/branding`, `POST /api/admin/branding/logo`, `DELETE /api/admin/branding/logo`.
    - `ReceiptService.java` & `ReceiptData.java`: branded receipts with school primary color header band and graceful logo embedding (never crashes on logo URL failure).
    - Frontend API `branding.ts` exported in `api/index.ts`.
    - Frontend page `SchoolBrandingPage.tsx` with instant preview, color picker, validation, and real-time live preview.
    - `AdminLayout.tsx`: shows school logo / colored initials badge + name + tagline in sidebar header for `SCHOOL_ADMIN`; added "Branding" link in sidebar navigation.
    - Route `/admin/branding` registered in `App.tsx`.
- Step 3: Bulk student CSV import — COMPLETE
    - DTOs `CsvImportResult.java` and `CsvRowError.java` for detailed import results.
    - Template file `/docs/student-import-template.csv` and downloadable endpoint `GET /api/admin/students/import/template`.
    - `StudentRepository`: added `existsBySchoolIdAndFullNameAndParentPhone` for fast duplicate detection within tenant school.
    - `CsvImportService`:
      - MultipartFile validation (< 5MB, `.csv` extension, non-empty).
      - Header validation with UTF-8 BOM tolerance.
      - Fault-tolerant row parser with Ethiopian phone sanitization and required field checks.
      - Duplicates skipped rather than errored, preserving batch progress.
      - Integrated `NotificationCenterService` notification (`STUDENT_ADDED`, `IMPORT`) and `AuditLogService` audit trail (`BULK_STUDENT_IMPORT`).
    - `AdminController.java`: added `POST /api/admin/students/import` and `GET /api/admin/students/import/template`.
    - Unit test suite: `CsvImportServiceTest.java` (6 tests covering valid import, duplicate skipping, invalid row fault-tolerance, empty file, invalid header, non-csv file). Total backend tests: 87, 100% passing.
    - Frontend API: `importStudentsCsv` (60s timeout, multipart/form-data) and `downloadImportTemplate` in `src/api/students.ts`.
    - Frontend UI: `AdminStudentsPage.tsx` updated with "📥 Import CSV" button, drag-and-drop file upload modal, template download button, format guide, real-time import progress spinner, comprehensive results view (success, skipped duplicates, errors list with row numbers & reasons), and automatic TanStack Query cache invalidation (`['students']`).
    - Verified `npm run build` passing with zero TypeScript errors.
- Step 4: Regional filtering & school organization — COMPLETE
    - Backend Reference Data: `EthiopiaRegions.java` containing 13 Ethiopian regions and their major cities (`REGIONS_WITH_CITIES`, `getAllRegions()`, `getCitiesForRegion()`, `isValidRegion()`).
    - Geographic Fields: `city` and `region` verified/added on `School.java`, `SchoolResponse.java`, `CreateSchoolRequest.java`, and mapped across services (`SchoolRegistrationService`, `DataSeeder`).
    - Repository & Analytics:
      - `SchoolRepository`: queries `findByRegionOrderByNameAsc`, `findByCityOrderByNameAsc`, `findByRegionAndSubscriptionStatus`, `findByNameContainingIgnoreCase`, `findDistinctRegions`, `findDistinctCities`, `countSchoolsByRegion`.
      - `StudentRepository`: added `Long countBySchoolIdAndIsActiveTrue(Long schoolId)`.
      - DTOs `RegionalSummary.java` and `CityBreakdown.java`.
      - `SchoolService`: added `getSchoolsByRegion`, `getSchoolsByCity`, `searchSchoolsByName`, `getRegionalSummaries` (aggregated metrics: total, active, trial, inactive schools, total active students, city breakdown).
    - Endpoints & Security:
      - `ReferenceController.java`: public endpoints `GET /api/reference/regions` and `GET /api/reference/regions/{region}/cities` permitted in `SecurityConfig` (`/api/reference/**`).
      - `SuperAdminController.java`: updated `GET /api/superadmin/schools` to accept query params `?region={region}&city={city}&status={status}&search={name}`, and added `GET /api/superadmin/schools/regional-summary`.
    - Unit Tests: `RegionalFilteringTest.java` (5 unit tests covering region reference retrieval, city retrieval, unknown region fallback, regional summary aggregation, and school filtering by region). Total backend tests: 92, 100% passing.
    - Frontend API: `src/api/reference.ts` (`getEthiopianRegions`, `getCitiesForRegion`, `getRegionalSummary`, `getSchoolsFiltered`, types `RegionalSummary`, `CityBreakdown`) exported in `src/api/index.ts`.
    - Frontend UI:
      - `SuperAdminSchoolsPage.tsx`:
        - Regional summary cards at the top displaying school counts and active/trial breakdown; cards act as interactive clickable toggle filters with "✕ Clear region filter" button.
        - Filter toolbar with 400ms debounced search input, Region dropdown (all 13 Ethiopian regions), dynamic City dropdown (only visible when region selected and resets on region change), Status dropdown (ACTIVE, TRIAL, INACTIVE), and dynamic result count badge.
        - Table enhanced with dedicated "Region" and "City" columns.
      - `SchoolRegistrationPage.tsx`:
        - Replaced manual text inputs for region and city with dynamic cascading select dropdowns powered by `/api/reference/regions`.
        - City dropdown resets automatically on region change, includes an "Other" option with a fallback custom text input for unlisted cities.
    - Build & Verification: `npm run build` passes with zero TypeScript errors; 92 backend tests pass with zero failures.
- Step 5: Amharic language support — COMPLETE
    - Scope: Parent portal only (Admin & Super Admin remain 100% English only).
    - Backend:
      - `Parent.java`: Added `@Builder.Default @Column(name = "preferred_language") private String preferredLanguage = "en";`.
      - DTOs: `ParentAuthResponse.java` and `ParentProfileResponse.java` updated with `preferredLanguage`.
      - `ParentAuthService.java`: Included `preferredLanguage` in `registerParent` and `loginParent` responses.
      - `ParentService.java`: Populated `preferredLanguage` in `getParentProfile`.
      - `ProfileController.java`: Added endpoint `PUT /api/profile/language` accepting JSON `{"language": "en" | "am"}` to update and persist parent language preference.
      - Unit Tests: `ParentLanguageTest.java` (4 tests verifying default "en", update to "am", validation rejection of invalid language codes, and response mapping). Backend test suite: 96 tests, 100% passing.
    - Frontend:
      - `frontend/src/i18n/translations.ts`: Complete translation dictionary with typed `Language` ('en' | 'am') and `TranslationKey`. Fallbacks gracefully to English keys.
      - `frontend/src/i18n/LanguageContext.tsx`: `LanguageProvider` with `useLanguage()`, syncs with `document.documentElement.lang`, and persists to `localStorage.getItem('schoolpay_language')`.
      - `frontend/src/components/parent/LanguageToggle.tsx`: Sleek pill toggle (`EN` | `አማ`) with active badge styling.
      - Typography & CSS: Loaded Google Font `Noto Sans Ethiopic` in `index.html` and configured `:lang(am) { line-height: 1.8; }` in `index.css`.
      - Store & API: `authStore.ts` syncs language from login response to `localStorage` and HTML `lang`; `src/api/profile.ts` provides `updateLanguagePreference`.
      - Integrated Across Parent Views:
        - `LoginPage.tsx`: Language toggle visible only on the Parent tab; translated labels, placeholders, and buttons.
        - `ParentLayout.tsx`: Language toggle in top navigation header; bottom navigation bar labels translated.
        - `ParentHomePage.tsx`: Translated greetings, cards, table headers, status badges, and empty states.
        - `ParentPayPage.tsx`: Translated fee selections, payment method descriptions, dynamic action button (`payWith`), and offline warning.
        - `ParentPaymentResultPage.tsx`: Translated payment success/failure messages, reference, date, and actions.
        - `ParentHistoryPage.tsx`: Translated title, search input placeholder, retry action, empty state, and receipt view button.
        - `ParentProfilePage.tsx`: Translated profile sections, form labels, save actions, PIN change, SMS toggles, and logout.
        - `ReceiptViewer.tsx`: Translated receipt header, receipt number, student/school details, amount, and print/close buttons.
        - Common Components (`OfflineBanner.tsx`, `InstallPrompt.tsx`): Supports translated messages in parent layout while defaulting to English in admin layout.
      - Route Scoping: `LanguageProvider` wraps parent routes and auth pages only (`/login`, `/register`, `/parent`). Admin and Super Admin routes are strictly untouched and remain English only.
      - Build & Verification: `npm run build` passes with zero TypeScript errors; 96 backend tests pass with zero failures.

---

### Phase 9 Summary
All 5 steps of Phase 9 (Multi-School Onboarding) are COMPLETE:
1. Self-service school registration with super admin review workflow
2. School branding & logo upload with receipt theming
3. Bulk student CSV import with fault tolerance and reporting
4. Regional filtering & organization with Ethiopian regions reference data
5. Amharic language support for parent portal

---

### Phase 10 — Code Refactoring & Optimization
- Step 1: Payment idempotency & cleanup — COMPLETE
  - Payment idempotency for duplicate webhooks
  - PENDING payment expiry job every 5 minutes
  - Stale payment cleanup
- Step 2: Pagination on all list endpoints — COMPLETE
  - Backend:
    - Generic wrapper: `PagedResponse<T>` (`content`, `page`, `size`, `totalElements`, `totalPages`, `first`, `last`, `empty`, static factory `from(Page<T>)`).
    - Repositories:
      - `StudentRepository`: `findBySchoolIdAndIsActiveTrue(Long, Pageable)`, `searchActiveStudents(Long, String, Pageable)`, `findBySchoolId(Long, Pageable)`.
      - `PaymentRepository`: `findBySchoolIdOrderByPaidAtDesc(Long, Pageable)`, `findBySchoolIdAndMonthAndYearOrderByPaidAtDesc(Long, Integer, Integer, Pageable)`, `findByStudentIdOrderByPaidAtDesc(Long, Pageable)`, `findParentPaymentHistory(List<Long>, Pageable)`.
      - `AuditLogRepository`: `findBySchoolIdOrderByLoggedAtDesc(Long, Pageable)`, `findAllByOrderByLoggedAtDesc(Pageable)`.
    - Services:
      - `StudentService`: `getActiveStudents(schoolId, page, size, search)` with sorting by fullName.
      - `PaymentService`: `getPaymentsBySchool(schoolId, month, year, page, size)`.
      - `AuditLogService`: `getSchoolAuditLogs(schoolId, page, size)`, `getAllAuditLogs(page, size)`.
      - `ParentService`: `getPaymentHistory(parentId, page, size)` with linked students resolution.
    - Controllers:
      - `AdminController`: `/api/admin/students`, `/api/admin/payments`, `/api/admin/audit-logs` with `page`, `size` capped at 100.
      - `ParentController`: `/api/parent/payments/history` with `page`, `size` capped at 50.
      - `SuperAdminController`: `/api/superadmin/audit-logs` with `page`, `size` capped at 100.
    - Unit Tests: `PaginationTest.java` (8 tests covering DTO mapping, student search pagination, payments pagination, audit logs pagination, parent history pagination). Total backend tests: 104, 100% passing.
  - Frontend:
    - Types: `PagedResponse<T>` and `StudentResponse` in `types/index.ts`.
    - API: `getStudents`, `getAdminPayments`, `getParentPaymentHistory`, `getAuditLogs`, `getSuperAdminAuditLogs` updated to accept `{ page, size }` and return `PagedResponse`.
    - Component: `Pagination.tsx` with start/end count ("Showing X-Y of Z"), ellipsis logic, first/prev/number/next/last buttons, hidden when totalPages <= 1.
    - Pages:
      - `AdminStudentsPage.tsx`: page state, 400ms search debounce, `placeholderData: keepPreviousData`, subtle `isFetching` indicator, student count, `<Pagination />`.
      - `AdminPaymentsPage.tsx`: page state reset on month/year change, `keepPreviousData`, subtle `isFetching` indicator, payment count, `<Pagination />`.
      - `AuditLogPage.tsx`: page state reset on filter/search change, `keepPreviousData`, total count, `<Pagination />`.
      - `SuperAdminAuditPage.tsx`: page state reset on filter/search change, `keepPreviousData`, total count, `<Pagination />`.
      - `ParentHistoryPage.tsx`: page state reset on filter change, `keepPreviousData`, total count, `<Pagination />`.
- Step 3: API URL Fix & SubscriptionTxRef — COMPLETE
  - Frontend:
    - `client.ts`: Uses `import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api'`.
    - Environment files: `.env.development`, `.env.production` (committed), `.env.staging` configured.
    - Startup validator: `envCheck.ts` runs on app startup (`main.tsx`), warns on missing URL in dev, logs error if production bundle uses localhost.
    - Docker & CI: Dockerfile build-arg `VITE_API_BASE_URL` passed in Docker build and GitHub Actions `cd.yml`.
  - Backend:
    - Schema Changes:
      - `subscriptions` table: added column `subscription_tx_ref` (`VARCHAR(255)`, `UNIQUE`, `NULLABLE`).
      - Existing rows: `subscription_tx_ref = NULL` (pre-migration payments used notes field).
      - New payments: store generated txRef in `subscription_tx_ref` column.
      - Backward compatibility: `findByNotesContaining` kept as fallback for old payments.
    - `SubscriptionRepository`: Added `findBySubscriptionTxRef(String txRef)` alongside legacy `findByNotesContaining`.
    - `SubscriptionPaymentService`:
      - `initiateSubscriptionPayment`: saves txRef to `subscription.subscriptionTxRef`.
      - `confirmSubscriptionPayment`: primary lookup by `findBySubscriptionTxRef`, fallback to `findByNotesContaining`, with duplicate webhook idempotency check.
      - `getSubscriptionPaymentStatus`: primary lookup by `findBySubscriptionTxRef`, fallback to `findByNotesContaining`.
    - Tests: `SubscriptionTxRefTest.java` (7 unit tests covering dedicated column lookup, notes fallback, idempotency, tenant security). Total backend tests: 111, 100% passing.
- Step 4: N+1 Query Fixes & HttpOnly Cookies — COMPLETE
  - Backend:
    - `PaymentRepository`: Replaced student/fee query loops with bulk queries & aggregations (`findAllPaidBySchoolAndYear`, `getMonthlyTotals`, `getFeeTypeBreakdown`, `getMethodBreakdown`, `countDistinctStudentsPaid`, `findStudentsWithUnpaidFees`, `getPeakPaymentDays`, `getTotalCollectedByMonth`, `getSystemMonthlyTotals`).
    - `SchoolRepository` & `StudentRepository`: Added `countBySubscriptionStatus` and `countByIsActiveTrue`.
    - `AnalyticsService`: Completely rewritten to run ~8 aggregation queries instead of 2000+ looping queries per page load (<500ms response).
    - `CookieUtil`: Created HttpOnly, Secure, SameSite=Lax cookie utility (`schoolpay_refresh`, path `/api/auth`, maxAge 7 days).
    - `AuthController`: Sets HttpOnly refresh token cookie on login, parent login, parent register, and token refresh; reads refresh token from cookie first with JSON body fallback; clears cookie on logout.
    - `CorsConfig`: Configured `setAllowCredentials(true)` with strict `setAllowedOriginPatterns`.
    - Unit Tests: `CookieUtilTest.java` (4 tests) and `AnalyticsServiceNPlusOneTest.java` (2 tests). Total backend tests: 117, 100% passing.
  - Frontend:
    - `client.ts`: Configured `withCredentials: true` on Axios client; silent refresh interceptor posts `{}` without sending token in request body.
    - `authStore.ts`: Removed refresh token storage from `localStorage` (only JWT access token stored); `logout()` issues backend call to clear HttpOnly cookie and revoke token.
- Step 5: Global Toast System & Skeleton Loaders — COMPLETE
  - Frontend:
    - Sonner: Installed `sonner` package, mounted `<Toaster />` at root in `App.tsx` with top-center position, richColors, and custom theme styling.
    - Standardized Toast Util (`utils/toast.ts`): `showSuccess`, `showError`, `showWarning`, `showInfo`, `showLoadingToast`, `updateToastSuccess`, `updateToastError`, `toastMessages`, and `getErrorMessage(error: unknown)`.
    - Global Mutation Error Handler (`main.tsx`): TanStack Query QueryClient configured with global mutation `onError` fallback.
    - Skeleton Enhancements (`Skeleton.tsx`): `variant?: 'line' | 'card' | 'circle' | 'table' | 'stat'`, configurable lines, rows, and heights.
    - Page Skeleton Loaders:
      - `AdminDashboardPage.tsx`: Stats grid, chart, and recent payments table skeleton.
      - `AdminStudentsPage.tsx`: Search bar and table skeleton.
      - `AdminPaymentsPage.tsx`: Header, stats cards, and payments table skeleton.
      - `ParentHomePage.tsx`: Greeting, stats, and student card skeletons.
      - `ParentPayPage.tsx`: Header, fee selector, amount, method, and pay button skeletons.
      - `ParentHistoryPage.tsx`: Search bar, year overview chart, and payment rows skeleton.
    - Replaced All Local Inconsistent Error States with Global Toasts:
      - `AdminStudentsPage.tsx`
      - `AdminPaymentsPage.tsx`
      - `AdminFeesPage.tsx`
      - `AdminProfilePage.tsx`
      - `SchoolBrandingPage.tsx`
      - `SuperAdminSchoolsPage.tsx`
      - `SuperAdminSubscriptionsPage.tsx`
      - `SuperAdminRegistrationsPage.tsx`
      - `ParentProfilePage.tsx`
      - `ParentPayPage.tsx`
      - `SubscriptionPaymentPage.tsx`
    - Verified: `npx tsc -b && vite build` built cleanly with zero TypeScript errors. Total backend tests: 117 passing.

---

## Phase 10 Step 6 — Cache & Audit Diffs

### Cached Endpoints
- fee-types: active and all per school (10 min TTL)
- school-branding: per school (10 min TTL)
- ethiopia-regions: all regions (24 hour TTL)
- active-fee-types: per school (5 min TTL)
- school-info: per school (5 min TTL)
- dashboard-stats: per school+month+year (2 min TTL)
- notification-count: per school (30 sec TTL)

### Cache Eviction Rules
- Fee types evicted: on create, update, deactivate, reactivate
- School branding evicted: on update, logo upload, logo delete
- Dashboard evicted: on every payment recorded
- Notification count evicted: on create, mark-read, mark-all-read
- School info evicted: on subscription change

### Audit Log Slim Diffs
- AuditDiff utility for building slim diffs
- Only changed fields stored in before/after
- Passwords/PINs stored as [REDACTED]/[CHANGED]
- Max 1000 chars for before/after state JSON
- Max 500 chars for description and error fields

### Cache Monitoring
- GET /api/superadmin/cache/stats (SUPER_ADMIN)
- DELETE /api/superadmin/cache/clear (SUPER_ADMIN)

---

## Phase 10 Step 7 — CSV Chunking, Dead Code Removal & Final Cleanup

### Step 7A: ImportJob Entity & Repository
- `ImportJob` entity extending `BaseEntity` (`schoolId`, `status`, `totalRows`, `processedRows`, `successCount`, `errorCount`, `skippedCount`, `errorsJson`, `startedAt`, `completedAt`, `initiatedBy`).
- `ImportJobRepository`: `findBySchoolIdOrderByCreatedAtDesc`, `findByIdAndSchoolId`.

### Step 7B: Async Chunked CSV Import Service
- `CsvImportService.initiateImport`: Accepts CSV, validates file & header, persists `ImportJob` (status QUEUED), returns job immediately (< 100ms response).
- `CsvImportService.processImportAsync`: Runs via `@Async` in background in chunks of 50 (`CHUNK_SIZE = 50`), tracks duplicates and errors (capped at 50), updates progress after each chunk, serializes `errorsJson`, logs audit diff and in-app notification.
- `getJobStatus(jobId, schoolId)` and `getImportHistory(schoolId)`.

### Step 7C: Admin Import Endpoints
- `POST /api/admin/students/import`: Returns `ApiResponse<ImportJob>` immediately.
- `GET /api/admin/students/import/status/{jobId}`: Polls progress and real-time counts.
- `GET /api/admin/students/import/history`: Retrieves recent jobs for school.

### Step 7D: Frontend Real-Time Progress Bar & Modal
- `AdminStudentsPage.tsx`: Integrates `startImportMutation`, polls `/status/{jobId}` every 1s while PROCESSING, displays dynamic progress bar (`processedRows / totalRows`), real-time counts (Imported, Skipped, Errors), error breakdown drawer, and automatic query cache invalidation on completion.

### Step 7E & 7F: Dead Code Removal & Refactoring
- Removed unused unpaginated `getPaymentsBySchool` in `PaymentService.java`.
- Removed unused unpaginated `getStudentsBySchool` in `StudentService.java`.
- Configurable test data seeding via `app.seed-test-data` in `DataSeeder.java` (`app.seed-test-data=false` in prod profile, `true` in dev profile).
- Removed all debugging `console.log` and `console.warn` statements from frontend.
- Centralized all browser blob downloads into `frontend/src/utils/download.ts` (`triggerFileDownload`, `downloadPdf`, `downloadExcel`, `downloadCsv`) and refactored `payments.ts`, `parent.ts`, `subscription-payment.ts`, `students.ts`.
- Removed local error/toast banner states in favor of global Sonner toast system.

---

## Phase 10: Refinement & Hardening — COMPLETE

### Steps Completed
- Step 1: Payment idempotency + PENDING expiry job
- Step 2: Pagination on all list endpoints
- Step 3: API URL fix + SubscriptionTxRef column
- Step 4: N+1 query fixes + HttpOnly cookies
- Step 5: Global Sonner toasts + skeleton loaders
- Step 6: Spring Caffeine cache + audit slim diffs
- Step 7: CSV chunking + dead code removal

### Key Improvements Made
- Webhook idempotency: duplicate webhooks ignored
- PENDING payments expire after 30 minutes
- All list endpoints paginated (default 20/page)
- Analytics: ~2000 queries → ~8 queries (<500ms response)
- Refresh tokens in HttpOnly cookies (XSS safe)
- Consistent toast notifications everywhere via Sonner
- Skeleton loaders on all critical pages
- Fee types, branding, regions cached in memory via Caffeine
- Audit logs store slim diffs not full objects
- CSV import is chunked and async with real-time progress polling
- Dead code removed, console.logs cleaned across codebase
- Test data controlled by app.seed-test-data flag
- Centralized triggerFileDownload in utils/download.ts

### Production Checklist (Before Going Live)
- [x] Fail-fast validator halts prod startup on missing/placeholder secrets
- [ ] Rotate database password in Supabase console
- [ ] Set app.seed-test-data=false in prod
- [ ] Set COOKIE_SECURE=true in prod
- [ ] Set AT_SANDBOX=false (real SMS)
- [ ] Set TELEBIRR_SANDBOX=false
- [ ] Set CBE_SANDBOX=false
- [ ] Change default seeded super admin password
- [ ] Set real SCHOOLPAY_MERCHANT_PHONE
- [ ] Verify VITE_API_BASE_URL in Vercel/Docker
- [ ] Run database indexes SQL in Supabase
- [ ] Set up UptimeRobot monitoring
- [ ] Configure GitHub secrets for CD

### Project Status: PRODUCTION READY & HARDENED
All 10 phases complete, Phase 11 hardening underway. SchoolPay is a secure,
performant, deployable multi-school SaaS platform.

---

## Phase 11: Production Hardening & Launch Readiness

### Step 1 — Secrets, Config Validation & Documentation Cleanup (COMPLETE)
- **Secrets Audit & Sanitization:**
  - Audited git history and repository for committed secrets.
  - Replaced all real-looking credentials and project references across `.env.docker.example`, `scripts/env.production.template`, `backend/.env.example`, `backend/src/main/resources/application.properties`, and documentation with clear placeholders (`CHANGE_ME_GENERATE_WITH_openssl_rand_base64_64`, `CHANGE_ME_SUPABASE_DB_PASSWORD`, etc.).
  - Removed all database connection strings, project IDs, and seed passwords from `AGENT_MEMORY.md`, referencing `backend/.env` instead.
- **Fail-Fast Configuration Validation (`ProductionConfigValidator`):**
  - Removed default fallback value for `jwt.secret` in `application.properties`.
  - Implemented `@Component` `ProductionConfigValidator` with `@PostConstruct` check that stops application startup in `prod` Spring profile if:
    1. `JWT_SECRET` is shorter than 64 characters or equals a known placeholder/default.
    2. `DB_PASSWORD` is empty or whitespace.
    3. `COOKIE_SECURE` (`app.cookie.secure`) is not true.
    4. Any sandbox mode (`payment.telebirr.sandbox-mode`, `payment.telebirr.cbe-sandbox-mode`, `sms.africastalking.sandbox-mode`) is true.
    5. `app.seed-test-data` is true.
  - In non-production profiles (`dev`, `test`, default), violations emit warnings rather than aborting startup.
  - Created 13 unit tests in `ProductionConfigValidatorTest` and integration startup failure test in `ProdProfileStartupTest`. Total backend tests: 140, 100% passing.
- **Docker Compose Consistency:**
  - Standardized network name to `schoolpay-network` across both `docker-compose.yml` and `docker-compose.prod.yml`.
  - Added all required environment variables to `docker-compose.prod.yml` (`COOKIE_SECURE`, `COOKIE_DOMAIN`, `COOKIE_SAME_SITE`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY`, Telebirr/CBE keys, merchant account, seed flags).
  - Stripped all default values for secrets across both compose files.
- **Documentation Overhaul:**
  - Fully rewrote `README.md` with accurate stack (PostgreSQL/Supabase, Java 17), prerequisites, environment configuration, local run scripts, Docker instructions, and test commands.
  - Cleaned `AGENT_MEMORY.md` of contradictions (Java version, 15m/7d JWT expiry, dynamic `VITE_API_BASE_URL`, removed duplicated Phase 8 section and stale MySQL references).

### Step 2 — Flyway Migrations & Real-PostgreSQL Tests (NO DOCKER) (COMPLETE)
- **Constraint Note:** Docker is NOT available on the dev machine: never use Testcontainers or suggest docker commands for local work. Tests run as a normal (non-admin) Windows user.
- **Dependencies (`backend/pom.xml`):**
  - Added `flyway-core` and `flyway-database-postgresql` (Spring Boot managed version).
  - Added `io.zonky.test:embedded-postgres:2.2.2` (test scope) with `embedded-postgres-binaries-bom:16.7.0` (pinned to PostgreSQL 16.7.0 binaries). Real PostgreSQL binaries run by the JVM, 0 Docker dependencies.
  - Added `flyway-maven-plugin` configured with `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` env vars for baseline/migrate commands without Docker.
- **Migration Scripts (`backend/src/main/resources/db/migration/`):**
  - `V1__baseline_schema.sql`: Full baseline schema matching existing JPA entities (15 tables: `schools`, `admins`, `parents`, `students`, `fee_types`, `payments`, `subscriptions`, `notifications`, `reminder_logs`, `notification_preferences`, `refresh_tokens`, `login_attempts`, `audit_logs`, `school_registrations`, `import_jobs`).
  - `V2__performance_indexes.sql`: 13 production performance and composite tenant indexes (`school_id + month + year` on payments, `school_id + is_active` on students, `student_id + paid_at DESC`, `school_id + year + month` on subscriptions, etc.).
  - `V3__constraints_hardening.sql`: Safe domain constraints (CHECK `amount > 0` on payments & fee_types, CHECK `amount >= 0` on subscriptions, CHECK valid months 1-12, NOT NULL on tenant `school_id` for subscriptions, notifications, reminder_logs). All statements idempotent via `DO $$` blocks.
- **Configuration per Profile:**
  - `application.properties`: `spring.flyway.enabled=true`, `spring.flyway.validate-on-migrate=true`, `spring.jpa.hibernate.ddl-auto=validate`.
  - Documented rule: existing production DB contains V1 schema and must be baselined at version 1 once via `mvnw flyway:baseline`. Fresh databases (dev, tests, staging) run V1-V3 automatically.
  - Supabase advisory locks note: requires session pooler (port 5432) or direct connection, not transaction pooler (port 6543).
  - Extended `ProductionConfigValidator`: halts production startup if `spring.jpa.hibernate.ddl-auto` is anything other than `validate` or `none`.
- **Embedded PostgreSQL 16 Test Suite:**
  - Created `AbstractPostgresIT`: starts ONE singleton embedded PostgreSQL 16 instance per JVM, dynamically configures DataSource properties, runs Flyway migrations, and registers clean shutdown hook.
  - Migrated integration tests (`OwaspComplianceTest`, `SqlInjectionAuditTest`, `SchoolpayApplicationTests`) to extend `AbstractPostgresIT`.
  - Created `SchemaMigrationTest`: validates clean V1-V3 migration on empty database, verifies Hibernate `validate` passes (no entity/migration drift), and verifies second migration is a no-op.
  - Created `PostgreSqlRepositoryTest`: verifies PostgreSQL aggregation queries (`getMonthlyTotals`, `getFeeTypeBreakdown`, `getMethodBreakdown`, `getPeakPaymentDays` with standard HQL `DAY(p.paidAt)`), duplicate payment check, and unique constraint on `subscription_tx_ref`.
  - Purged H2: Removed H2 dependency and `application-h2.properties`; updated `.github/workflows/ci.yml` to remove H2 profile flags.
  - Total backend tests: 148 automated tests, 100% passing against real PostgreSQL 16.
- **Golden Rules:**
  - All schema changes go through a new Flyway migration (`V<N>__short_description.sql`).
  - Never edit an applied migration file.
  - Never use `ddl-auto=update` or `create`. Entity changes without a matching migration fail `SchemaMigrationTest`.
  - Commit to the current branch ONLY. NEVER push to main, NEVER merge into main, NEVER force-push. main triggers production deployment.

### Step 3 — Payment State Machine, Webhook Security & Reconciliation (COMPLETE)
- **Convention:** Payment status changes ONLY via `PaymentStateMachine`. Webhooks are verified before processing.
- **Payment State Machine (`PaymentStateMachine.java`):**
  - Strict transition matrix: `PENDING -> PAID | FAILED | EXPIRED | CANCELLED`, `PAID -> REFUNDED`. All other states are terminal.
  - Illegal status changes throw `IllegalPaymentStateException` (HTTP 409 Conflict).
  - All transitions record an immutable row in `payment_status_history` in the same transaction (captures `payment_id`, `from_status`, `to_status`, `reason`, `source`, `created_at`).
  - Eliminated all direct `payment.setStatus(...)` calls across `PaymentService`, `TelebirrPaymentService`, `CbePaymentService`, `SubscriptionPaymentService`, and scheduled jobs.
- **Gateway Adapter Architecture (`com.schoolpay.gateway`):**
  - Defined `PaymentGatewayAdapter` interface with `initiate`, `parseWebhook`, `verifyWebhookSignature`, `queryStatus`, and `supports`.
  - Concrete adapters: `TelebirrGatewayAdapter`, `CbeGatewayAdapter`, `SandboxGatewayAdapter`. Gateway-specific production details flagged with `// TODO(GATEWAY-DOCS)`.
  - `GatewayRegistry` resolves adapters by payment method. Centralized shared logic in `PaymentProcessingService`.
- **Webhook Security & Replay Defense:**
  - Webhook signatures verified before any database read or write. Invalid/missing signatures reject with HTTP 401 Unauthorized and log `WEBHOOK_REJECTED` audit entry.
  - In production (`app.payment.sandbox=false`), unsigned webhooks cannot be accepted under any circumstances.
  - SHA-256 raw payload hash and gateway event IDs recorded in `webhook_events` (`gateway`, `payload_hash` unique). Replay attempts return idempotent 200 OK with zero side effects.
  - Amount mismatch validation: compares gateway amount against internal expected fee (`feeType.amount`). Discrepancies prevent `PAID` transition and route to manual review.
  - Secured subscription payment webhooks and verified `/api/payments/sandbox/confirm/{txRef}` returns HTTP 404 NOT FOUND when sandbox mode is disabled.
- **Manual Review Queue (`payment_review_queue`):**
  - Flags and quarantines `LATE_PAYMENT` (PAID webhook for expired payment), `AMOUNT_MISMATCH`, `UNKNOWN_TXREF`, and `STATUS_CONFLICT`.
  - Super admin endpoints: `GET /api/superadmin/payment-reviews` (paginated, filterable), `GET /api/superadmin/payment-reviews/pending-count`, `PUT /api/superadmin/payment-reviews/{id}/resolve` (`ACCEPT_PAYMENT` / `REJECT_PAYMENT` with audit logging).
  - Frontend UI: `SuperAdminPaymentReviewsPage` with live pending review badge in sidebar, resolution modal, and Sonner feedback.
- **Automated Daily Reconciliation & Expiry Hardening:**
  - Scheduled daily at 02:30 Africa/Addis_Ababa: inspects payments in `PENDING` or `PAID` status over the last 3 days against gateway status inquiry. Auto-fixes safe mismatches (`PENDING -> PAID`), quarantines unsafe mismatches in review queue. Runs recorded in `reconciliation_runs`.
  - Super Admin trigger: `POST /api/superadmin/reconciliation/run` and `GET /api/superadmin/reconciliation/runs`.
  - Pending payment expiry hardening: queries gateway status prior to expiring 30-min stale payments. If confirmed paid, marks `PAID`; if query fails, leaves `PENDING`.
  - Protected against multi-instance concurrency using PostgreSQL session advisory locks (`987654321L` for reconciliation, `987654322L` for expiry) via dedicated JDBC connection management in `AdvisoryLockService`.
- **Settlement Configuration (Data Model Only):**
  - Added nullable `settlement_method` (`VIA_SCHOOLPAY` | `DIRECT_TO_SCHOOL`) and `merchant_account_ref` columns to `schools` table in Flyway V4.
  - Editable via Super Admin School management. Documented NBE aggregation licensing requirement note in `docs/payments.md`.
- **Flyway Migration V4 (`V4__payment_hardening_and_state_machine.sql`):**
  - Creates `payment_status_history`, `webhook_events`, `payment_review_queue`, `reconciliation_runs`, and alters `schools`.

---

## Phase 11 Step 4 — Tenant Isolation Hardening & Async Context Propagation
- **Core Principle:** Defense-in-depth tenant isolation across application layer, test backstop, and database layer.
- **Tenant Repositories Scoped Query Convention:**
  - Repositories for tenant entities (`students`, `fee_types`, `payments`, `subscriptions`, `notifications`, `reminder_logs`, `audit_logs`, `import_jobs`) expose ONLY school-scoped methods (`findByIdAndSchoolId`, `existsByIdAndSchoolId`, `deleteByIdAndSchoolId`, `findBySchoolId`).
  - Unscoped lookups without `schoolId` are strictly forbidden for business flows. Any intentional unscoped lookup (super admin views, payment webhook resolution by `txRef`) must be annotated with `@CrossTenantAccess(reason = "...")`.
  - Architecture tests (`TenantIsolationArchitectureTest`) enforce this at build time via ArchUnit.
- **Cross-Tenant Access Returns HTTP 404 (Not 403):**
  - Cross-tenant access attempts immediately return generic HTTP 404 NOT FOUND so resource existence is never disclosed.
  - `TenantAccessException` is retained internally to audit log `CROSS_TENANT_ACCESS_ATTEMPT` with masked caller details, while translating to a generic 404 response in `GlobalExceptionHandler`.
- **Async & Scheduled Context Propagation:**
  - `@Async` methods receive `schoolId` explicitly as a method argument (`auditLogService.logAdminAction`, `csvImportService.processImportAsync`, reminders). Neither `TenantContext` nor `SecurityContext` is read directly inside async threads.
  - `ContextCopyingTaskDecorator` on `ThreadPoolTaskExecutor` automatically clones context and cleans up in a `finally` block as a safety net.
  - Scheduled jobs (`ScheduledTasks`, `SubscriptionService`) set and clear `TenantContext` per school inside `try ... finally { TenantContext.clear(); }`.
  - Webhooks bind `TenantContext` from resolved record and clear in `finally`.
  - `RateLimitFilter` explicitly clears `TenantContext` in a `finally` block on all paths.
- **Tenant Caches & File Storage Namespacing:**
  - All `@Cacheable` and `@CacheEvict` keys include `schoolId` (e.g., `#schoolId + '::all'`).
  - File uploads (logos) are namespaced under `school-logos/{schoolId}/` with ownership validation on delete/read.
- **PostgreSQL Row-Level Security (Flyway V5):**
  - Flyway migration `V5__row_level_security.sql` creates `schoolpay_app` role and fail-closed RLS policies on all tenant tables using `current_setting('app.current_school_id', true)` and `app.bypass_rls = 'on'`.
  - Intentionally does NOT use `FORCE ROW LEVEL SECURITY`, guaranteeing a 100% behavioral NO-OP for the current production `postgres` connection.
  - `TenantSessionAspect` provides transaction-local `set_config` hooks when `app.rls.enabled=true`.
  - Step-by-step activation and rollback guide documented in `docs/rls-activation.md`.
- **Testing & Quality Gates:**
  - `TenantIsolationArchitectureTest`: ArchUnit build-time rules verifying scoped repository methods, `@CrossTenantAccess` usage, and controller parameters.
  - `CrossTenantAttackIT`: Real PostgreSQL integration tests dynamically discovering all `/api/admin/**` and `/api/parent/**` routes, proving 404 on cross-tenant attacks and zero database mutations.
  - `RowLevelSecurityIT`: Real PostgreSQL RLS tests verifying fail-closed behavior, tenant isolation, and super-admin bypass.
  - **Rule for Future Work:** Cross-tenant tests and ArchUnit rules must pass before any new endpoint is merged.

---

## Phase 11 Step 5 — Real Backups, Error Tracking (Sentry) & Structured Logging (COMPLETE)
- **Golden Conventions:**
  - **Never log or report PII.**
  - **Every request has a `requestId`.**
  - **Backups are encrypted, off-site, and restore-tested monthly.**
- **Part A: Real Database Backups & Disaster Recovery:**
  - `scripts/backup/backup-db.sh`:
    - Full PostgreSQL dump via `pg_dump -Fc --no-owner --no-privileges` over DIRECT or SESSION pooler connection string (port 5432, never transaction pooler 6543).
    - Client vs server major version pre-check (fails with upgrade command if client < server).
    - Asymmetric encryption via `age` using public key `AGE_PUBLIC_KEY` (private key kept strictly OFFLINE, never stored on droplet).
    - Provider-agnostic S3 object storage upload via `rclone` (`spaces:schoolpay-backups` or `b2:`).
    - Integrity verification: checks archive with `pg_restore --list` (asserts >= 50 catalog items) and verifies remote size.
    - Grandfather-father-son retention: 7 daily, 4 weekly, 6 monthly. Safe deletion protects newest backup and refuses deletion if count <= threshold.
    - File locking (`flock`), restrictive umask (`077`), trap cleanup, and dead-man's-switch alerting via Healthchecks.io (`HEALTHCHECK_PING_URL`). Supports `--dry-run`.
  - `scripts/backup/restore-test.sh`:
    - Automated restore drill script for scratch database. Refuses to run if target host matches production.
    - Decrypts with runtime `--key-file`, restores schema/data, and runs automated sanity checks (core table counts, latest payment, Flyway history, foreign key orphan checks), outputting a PASS/FAIL report.
  - `scripts/backup/schoolpay-backup.service` & `schoolpay-backup.timer`: Systemd timer for daily execution at 01:30 Africa/Addis_Ababa.
  - `docs/backup-restore.md`: Complete disaster recovery runbook covering full DB restore, single table restore, accidental school admin deletion recovery, Supabase tier PITR comparison, storage backup, and monthly drill checklist.
  - Backup Monitoring: Removed guessed `GET /api/superadmin/backup/status` to avoid returning unverified data. Backup freshness and alerting rely exclusively on Healthchecks.io dead-man's switch (`HEALTHCHECK_PING_URL`).
  - `scripts/backup/backup-storage.sh`: Dedicated Supabase Storage backup script backing up school logos to off-site object storage via REST API and `rclone`.
  - Step 5b Review Hardening:
    - `docker-compose.prod.yml` & `docker-compose.yml`: Passes `SENTRY_DSN=${SENTRY_DSN}` without defaults to backend, and `VITE_SENTRY_DSN` build arg to frontend.
    - Verified with `SentryInitializationTest`: Sentry is a complete no-op when `sentry.dsn` is blank, and initializes properly when DSN is set.
    - `scripts/backup/restore-test.sh`: Enforces key safety interlock — refuses execution if age key is under `/root` or `/opt/schoolpay` unless `--i-understand-temporary-key` is supplied; shreds temporary key with `shred -u` immediately upon decryption or exit.
    - `scripts/backup/backup-db.sh`: Compares client and server major versions cleanly and fails with exact PGDG repo upgrade commands if client < server. Tool prerequisites use official rclone installer (`curl https://rclone.org/install.sh | sudo bash`).
    - `schoolpay-backup.timer`: Uses `OnCalendar=*-*-* 22:30:00 UTC` (01:30 EAT year-round) for host timezone neutrality; verified with `systemd-analyze calendar`.
    - Documented URL-encoding rules for `DB_BACKUP_URL` passwords in `env.production.template` and `docs/backup-restore.md`.
- **Part B: Error Tracking (Sentry):**
  - Backend: Added `io.sentry:sentry-spring-boot-starter-jakarta:7.18.1`. Complete no-op when `SENTRY_DSN` is empty.
  - Privacy enforcement: `sendDefaultPii=false`, request bodies dropped, authorization/cookies stripped, query strings scrubbed.
  - `SentryEventScrubber` (`BeforeSendCallback`):
    - Drops expected 4xx business errors (400, 401, 403, 404, 409, 429, validation).
    - Scrubs Ethiopian phone numbers (`09...`, `+2519...`, `07...`, formatted with spaces/dashes), JWTs, PINs, passwords, and names.
    - Tags ONLY `schoolId` (numeric), `role`, `requestId`, `release`, and `job`. Never tags phone, name, or email.
    - Tested with `SentryEventScrubberTest` (100% passing).
  - Frontend: Added `@sentry/react` in `main.tsx` initialized only when `VITE_SENTRY_DSN` is set.
    - Session replay disabled completely (`replaysSessionSampleRate: 0`).
    - URLs scrubbed, input breadcrumbs dropped, role-only tagging.
    - `ErrorBoundary.tsx` reports uncaught exceptions.
    - Axios interceptor reports only 5xx and network errors.
    - CSP updated across `SecurityConfig.java`, `nginx/schoolpay.conf`, `nginx/nginx.prod.conf`, `frontend/nginx.conf`, and `frontend/vercel.json` to permit Sentry in `connect-src` only.
    - Toast error UI: Displays `Reference: XXXXXXXX` (Report ID) whenever `requestId` is present in API response.
    - GitHub Actions CD: Added optional source map upload step (skipped when `SENTRY_AUTH_TOKEN` is unset, never published publicly).
- **Part C: Structured Logging & Traceability:**
  - `RequestIdFilter`: Highest precedence filter (`@Order(Ordered.HIGHEST_PRECEDENCE)`). Validates incoming `X-Request-Id` (1-64 alphanumeric/dash/underscore) or generates UUID. Injects into MDC (`requestId`), response header, and exposed CORS headers.
  - `ApiResponse`: Enriched with `requestId` populated from MDC across all response methods.
  - `GlobalExceptionHandler`: All error responses (including 401 and 429 paths) include `requestId`.
  - Context Propagation:
    - `AsyncConfig.ContextCopyingTaskDecorator` captures `MDC.getCopyOfContextMap()`, applies to async worker thread, and clears in `finally`.
    - `ScheduledJobTracingAspect`: Injects unique `jobRunId` and `jobName` into MDC for every `@Scheduled` task, records `scheduled_job_failed` metric on failure, and clears MDC.
    - Tested with `MdcContextPropagationTest` (asserting zero thread leaks across pooled threads).
  - Structured Logging: Configured `logging.structured.format.console=ecs` for `prod` and `staging` profiles. Dev keeps human-readable format.
  - `AccessLoggingFilter`: Emits one access line per request with method, route TEMPLATE (`HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE`), status, duration ms, requestId, schoolId. Skips health checks. Emits WARN on requests > 1500ms.
  - Log Privacy Audit: Audited log statements, masked `reviewerPhone` in `SchoolRegistrationController`, and verified via `LogPrivacyTest` with logback appender.
  - Operational Metrics: Added non-throwing Micrometer counters to `SchoolPayMetrics`: `webhook_rejected`, `webhook_replayed`, `payment_review_queued`, `reconciliation_run_failed`, `scheduled_job_failed`, `sms_failed`.
  - Droplet Maintenance: `scripts/check-disk-and-certs.sh` checks disk space (>80%), SSL certificate expiration (<=14 days), and Docker daemon status.
  - Runbook: `docs/operations.md` documenting incident triage, Request ID lookup, rollback commands, and emergency payment kill switch.
- **Part D: Data Protection Documentation:**
  - `docs/data-protection.md`: Technical privacy breakdown detailing student/parent data collected, destination security, retention periods, and Ethiopian legal review notes.
- **Testing & Verification:**
  - Backend test suite: **173 automated tests, 100% passing** against real PostgreSQL 16 binaries (zero Docker).
  - Frontend: `npm run build` passing with **zero TypeScript errors**.

### Phase 11 Step 6A: Student Charge Ledger (Foundation)
- **Objective**: Introduce immutable snapshot ledger (`student_charges`) for what each student owes and has paid per fee type, month, and year. Foundation for future discounts (6B) and late fees (6C).
- **Zero Behaviour Change**: All endpoints, dashboards, reports, reminders, and payment amounts remain 100% identical. Golden regression test suite verified zero divergence.
- **Key Changes**:
  - `V6__student_charges_ledger.sql`: Added `student_charges` table with `base_amount`, `amount_paid`, `status` (`UNPAID`, `PARTIAL`, `PAID`, `WAIVED`, `CANCELLED`), `month` (1..12), `year`, unique constraint `(student_id, fee_type_id, month, year)`, check constraints, indexes, foreign keys, `payments.charge_id` column, idempotent backfill migration linking existing payments, and Step 4 RLS policy.
  - `FeeApplicabilityService`: Single source of truth determining if student owes a fee (e.g. active student, active fee type, bus student for bus fee).
  - `ChargeService`: Core snapshot generation and balance management.
    - `ensureCharge()`: Takes immutable snapshot of `fee_type.amount` as `base_amount`. Runs in isolated read-write transaction (`REQUIRES_NEW`).
    - `applyPayment()`: Atomic pessimistic-locked updates. Replays are idempotent. Amount mismatch routes to `payment_review_queue` (`AMOUNT_MISMATCH`).
    - `@Scheduled` monthly job (1st of month 03:00 `Africa/Addis_Ababa`) with Postgres advisory lock `7429183742L`, unique MDC `jobRunId`, and per-school error isolation.
  - `ChargeQueryService`: Batch queries without N+1 for student fee status.
  - Read path migrations: `StudentService.getStudentFeeStatus`, `ParentService.getStudentFeeStatus`, `ParentService.getParentDashboard`, `NotificationService.sendBulkPaymentReminders`, `ReportService.generateOutstandingFeesReport`, `ReportService.generateFeeCollectionSummary`.
  - Payment path migrations: `PaymentService.recordCashPayment`, `TelebirrPaymentService.initiatePayment`, `CbePaymentService.initiatePayment`, `PaymentStateMachine.transition` to `PAID`.
  - Architecture: Annotated `ChargeService` with `@CrossTenantAccess` to support scheduled multi-school jobs and cross-tenant validation. Added `StudentChargeRepository` to `TenantIsolationArchitectureTest.ruleA`.
- **Testing**:
  - `FeeModelGoldenRegressionTest`: 7 golden snapshots across active/inactive/bus students and fee changes. 100% match before and after refactoring.
  - `StudentChargeServiceIT`: 8 tests verifying backfill, concurrency (10 threads), immutability on fee changes, applicability filtering, school mismatch rejection, amount mismatch review queue routing, idempotent payment transitions, and scheduled runs.

### Phase 11 Step 6B: Partial Payments, Discounts, Sibling Rules & Adjustments
- **Objective**: Extend immutable ledger with partial payments, append-only adjustments, configurable sibling discounts on TUITION, student discounts (scholarship/hardship), and atomic non-retroactive recalculation.
- **Zero Regression Principle**: All features are per-school and OFF by default. With default settings, behavior and figures match Step 6A 100%. Golden test suite remains 100% green.
- **Key Backend Components**:
  - `V7__partial_payments_discounts_and_siblings.sql`:
    - Columns on `student_charges`: `discount_amount`, `late_fee_amount`, `amount_due` (`chk_student_charges_amount_due_math`), `due_date`, `version`.
    - `charge_adjustments` table (`DISCOUNT`, `LATE_FEE`, `WAIVER`, sources `SIBLING_RULE`, `STUDENT_DISCOUNT`, `ADMIN_MANUAL`, `SYSTEM`).
    - `student_discounts` table (`PERCENT`, `FIXED`, reasons `SCHOLARSHIP`, `STAFF_CHILD`, `HARDSHIP`, `OTHER`, private notes).
    - `school_payment_settings` table (`allow_partial_payments`, `min_partial_amount`, `sibling_discount_enabled`, `sibling_2nd_percent`, `sibling_3rd_plus_percent`, `allow_discount_stacking`).
    - `students.exclude_from_sibling_discount` column.
    - `payments.applied_to_charge` column and backfill.
    - `idx_payments_unique_pending_charge` partial unique index on `payments (charge_id) WHERE status = 'PENDING'`.
    - Row-Level Security on all 3 new tables with `schoolpay_app` policies.
  - `com.schoolpay.fee.DiscountCalculator`: Pure stateless math engine. Formula: `amount_due = base_amount - discount_amount + late_fee_amount`. Math is `RoundingMode.HALF_UP` to 2 decimal places. Capped at `base_amount`. Stacking: default single largest, or additive if enabled.
  - `com.schoolpay.util.PhoneNormalizer`: Canonical Ethiopian phone normalizer (`+2519...`).
  - `SiblingDiscountService`: Evaluates active TUITION students by parent phone sorted by `createdAt ASC, id ASC`, respecting `excludeFromSiblingDiscount`.
  - `ChargeService`: `ensureCharge` snapshots discounts & writes adjustments; `applyPayment` supports partial payments and routes overpayment to `payment_review_queue` (`AMOUNT_MISMATCH`). Added cache eviction.
  - `PaymentAmountResolver`: Enforces payment amount constraints across Cash, Telebirr, and CBE.
  - `ChargeAdminService` & `AdminController`: 9 admin endpoints for settings, discounts, sibling exclusions, manual adjustments, preview/apply recalculation with 409 conflict validation.
  - `ReportService`: Enhanced Outstanding Fees Report with Due, Paid, and Balance tracking while preserving existing column indices for 6A compatibility.
  - `DashboardService`: Cache eviction updated to `allEntries = true`.
- **Key Frontend Components**:
  - `api/payment-settings.ts`: Types and API client functions.
  - `AdminPaymentSettingsPage.tsx`: Settings configuration with non-retroactivity confirmation modal, partial payment threshold, sibling rules, discount stacking toggle, and recalculation trigger.
  - `RecalculateChargesModal.tsx`: Dry-run preview with KPI summary, charge diffs, family grouping tree, 409 conflict handling, and atomic apply.
  - `StudentFeeStatusModal.tsx`: 4-stat cards (Due, Discount, Paid, Balance), sibling exclusion toggle, and student discounts management (list + add form).
  - `ParentPayPage.tsx`: Remaining balance display, partial payment mode, and amount validation (`minPartial <= amount <= balance`).
  - `translations.ts`: English and Amharic translations for `partial`, `payPart`, `payFull`, `remainingBalance`, `discount`, `minPartialAmountError`, `maxPartialAmountError`.
- **Testing & Verification**:
  - 24/24 integration tests passing against embedded PostgreSQL 16:
    - `FeeModelGoldenRegressionTest` (7 tests): All golden snapshots pass unchanged.
    - `PartialPaymentsIT` (4 tests): Underpayment, partial installments, webhook idempotency, and concurrent overpayments.
    - `SiblingDiscountsIT` (6 tests): Position ordering, TUITION-only constraint, sibling exclusion, stacking toggle, phone normalization, and mixed families.
    - `ChargeNonRetroactivityIT` (4 tests): Fee amount immutability, preview delta verification, 409 conflict detection, and recalculation apply.
    - `DiscountPrivacyIT` (2 tests): Zero leakage in logs, Sentry, SMS, receipts, and parent endpoints.
    - `MigrationV7LegacySeededIT` (1 test): Seamless Flyway migration on pre-existing data.
  - `CrossTenantAttackIT`: 10/10 tests passing with 404 enforcement across all Step 6B endpoints.
  - `TenantIsolationArchitectureTest`: 3/3 ArchUnit tests passing.
  - `DiscountCalculatorTest`: Table-driven tests + 1,000 randomized property tests.
  - Frontend production build (`npm run build`): Passing with zero TypeScript errors.

### Phase 11 Step 6C — Due Dates, Late Fees, Early-Payment Discount & Platform Fee Ledger (COMPLETED)
- **Git Branch**: `phase11-step6c` (strictly working on this branch, never push to main).
- **Core Principles & Invariants**:
  - Default OFF for all new toggles: preserves previous baseline identically.
  - Non-retroactivity: Charges without due dates are never fined or early-discounted.
  - Single Late Fee Invariant: Applied at most once per charge (no compounding, no daily accumulation). Skips PAID, WAIVED, pending payment.
  - Early-Payment Discount: Requires clearing 100% of the remaining balance before or on cutoff date. Partial payments never qualify. Quote locked at creation.
  - Platform Fee: Governed by `school_fee_settings` (`NONE`, `ADDED_TO_PARENT`, `DEDUCTED_FROM_SCHOOL`). `Payment.amount` is ALWAYS the pure school principal.
  - Platform Fee Ledger: Single immutable row per payment in `platform_fee_ledger` with `status = 'ACCRUED'` upon payment confirmation, transitioned to `'VOIDED'` with `voided_at` upon refund. UNIQUE(payment_id), never deleted, no offsetting row. Digital payments only (Telebirr, CBE); cash and subscriptions always have zero platform fee.
  - Due Dates Calendar Limit: Restricted to days 1–28 (`chk_sps_due_date_day_of_month`) to prevent calendar arithmetic overflow across short months.
- **Database & Flyway**:
  - `V9__due_dates_late_fees_and_platform_fees.sql`: Baseline V9 introducing fee columns, settings tables, and initial RLS policies.
  - `V10__constraints_and_column_alignment.sql`: Renames `due_day_of_month` -> `due_date_day_of_month`, tightens check constraints (1-28 limit, flat/percent config validation, fee min <= max, payments non-negative amounts, DML grants on ledger).
- **Background Scheduled Jobs & Advisory Locking**:
  - `LateFeeService.runDailyLateFeeJob`: Daily at 01:00 AM EAT (`0 0 1 * * *`, `Africa/Addis_Ababa`), advisory lock `7429183743L` (transaction-scoped).
  - `PreDueReminderService.runDailyPreDueReminderJob`: Daily at 07:30 AM EAT (`0 30 7 * * *`, `Africa/Addis_Ababa`), advisory lock `7429183744L` (transaction-scoped).
  - `ChargeService.runMonthlyChargeGeneration`: 1st of month at 03:00 AM EAT (`0 0 3 1 * ?`, `Africa/Addis_Ababa`), advisory lock `7429183742L` (transaction-scoped).
  - `ReconciliationService.executeReconciliation`: Daily at 02:30 AM EAT (`0 30 2 * * *`, `Africa/Addis_Ababa`), advisory lock `987654321L` (transaction-scoped).
  - `PendingPaymentExpiryService.expireStalePendingPayments`: Every 5 minutes (`0 */5 * * * *`), advisory lock `987654322L` (transaction-scoped).
- **Testing & Verification**:
  - 100% test pass rate with embedded PostgreSQL 16 (Zonky).
  - Golden regression tests pass unchanged (`FeeModelGoldenRegressionTest`).
  - Pre-flight SQL verified on V1 schema; post-migration verified on V10 schema (`MigrationRehearsalIT`).
  - All 5 advisory locks tested under concurrent execution and Hikari pool size 3 (`Step6cAdvisoryLockAndConstraintsIT`).
  - Frontend production build verified (`npm run build`).

### Phase 12 Step 1 — Ethiopian Academic Calendar & Billing Periods (COMPLETED)
- **Git Branch**: `phase12-step1` (branched from `origin/phase11-step6c` / `d818617`).
- **Core Architecture & Calendar Engine**:
  - `CalendarType` enum: `ETHIOPIAN`, `GREGORIAN`.
  - `EthiopianCalendarUtil`:
    - Julian Day Number (JDN) mathematical conversion algorithm (epoch offset `1723856L`).
    - Bilingual month support (English & Amharic): Month 1 = Meskerem (መስከረም) through Month 12 = Nehase (ነሐሴ), Month 13 = Pagume (ጳጉሜ).
    - `getCurrentEthiopianDate()`, `getCurrentEthiopianYear()`, `getCurrentEthiopianMonth()`.
    - `getCurrentEthiopianBillingMonth()`: Month 13 (Pagume) capped at 12 to map into standard 1–12 monthly billing cycles.
    - `formatPeriod(int month, int year, CalendarType type, String lang)`: Formats periods as `Month Year` (e.g. `Tikimt 2017` / `ጥቅምት 2017` or `October 2026`).
    - `getCalendarInfo()`: Exposes current Ethiopian date, current academic billing month/year, and bilingual month names metadata.
- **Database Migration**:
  - `V14__add_calendar_type_to_schools.sql`:
    - Adds `calendar_type VARCHAR(20) NOT NULL DEFAULT 'ETHIOPIAN'` to `schools`.
    - Adds check constraint `chk_schools_calendar_type CHECK (calendar_type IN ('ETHIOPIAN', 'GREGORIAN'))`.
- **Backend Service & API Updates**:
  - `School.java`: Added `calendarType` column with `CalendarType` enum mapping.
  - DTOs: `SchoolResponse`, `SchoolBrandingRequest`, `SchoolBrandingResponse`, `CreateSchoolRequest`, `UpdateSchoolRequest` updated with `calendarType`.
  - `SchoolService`: Exposes and updates school calendar type.
  - `InputSanitizer.validateYear(int year)`: Supports valid Ethiopian academic years (`2015 <= year <= currentEthiopianYear + 2`) as well as valid Gregorian years (`2020 <= year <= currentGregorianYear + 1`).
  - Period formatting updated across:
    - `ReceiptService`: Formats billing periods based on school's `calendarType`.
    - `ReportService`: Resolves bilingual Ethiopian/Gregorian month names for reports.
    - `NotificationService`: Period names formatted via `calendarType`.
    - `PreDueReminderService`: Reminder messages format period using school's `calendarType`.
    - `PaymentService` & `PaymentProcessingService`: Receipts and payment reference periods format using school's `calendarType`.
  - `ReferenceController`: Public endpoint `GET /api/reference/calendar-info`.
- **Frontend Utilities & UI Integration**:
  - `frontend/src/utils/calendar.ts`: JDN mathematical conversion, bilingual month definitions (`ETHIOPIAN_MONTHS`, `GREGORIAN_MONTHS`), `getCurrentAcademicPeriod`, `getAcademicMonthOptions`, `getAcademicYearOptions`, `formatBillingPeriod`.
  - `frontend/src/i18n/translations.ts`: Added English and Amharic translations for months 1–13, calendar types, and selector labels.
  - `SchoolBrandingPage.tsx`: Added Ethiopian vs Gregorian calendar selection card with live descriptions.
  - Updated pages to use school's calendar mode and period helpers:
    - `AdminPaymentsPage.tsx`
    - `AdminReportsPage.tsx`
    - `AdminDashboardPage.tsx`
    - `AdminAnalyticsPage.tsx`
    - `ParentHomePage.tsx`
    - `ParentPayPage.tsx`
    - `ParentHistoryPage.tsx`
    - `ParentPaymentResultPage.tsx`
- **Testing & Verification**:
  - `EthiopianCalendarUtilTest`: 5/5 unit tests passed.
  - `SqlInjectionAuditTest`: 5/5 security audit tests passed.
  - `SchoolBrandingTest`: 7/7 passed.
  - `ReceiptServiceTest`: 3/3 passed.
  - `ReportServiceTest`: 4/4 passed (covering both Gregorian and Ethiopian calendars).
  - `FeeModelGoldenRegressionTest`: 7/7 golden snapshots passed.
  - Frontend production build (`npm run build`): Vite production bundle generated with 0 TypeScript errors.

---

## Payoneer-Inspired Frontend Upgrade (Agents 1–4)

A comprehensive UI/UX overhaul modernizing SchoolPay into a high-trust, institutional-grade Ethiopian FinTech platform inspired by Payoneer's visual kinematics and layout architectures:

### Agent 1 — REA Recon & Frontend Design Extraction
- Deliverable: `docs/payoneer-design-spec.md`
- Extracted complete design tokens, color hierarchy, typography standards, card geometry, Bento grids, and 56px transaction table kinematics.

### Agent 2 — Brand & Design System Architecture
- **Font Pairing (`index.html`)**: Plus Jakarta Sans (headings/branding), Inter (body/labels), Barlow Semi Condensed (high-contrast FinTech numerals via `.fintech-num`).
- **Tailwind Tokens (`tailwind.config.js`)**:
  - Imperial Navy core: `navy-900` (`#0B132B`), `navy-800` (`#1C2541`), `navy-700` (`#2E3856`).
  - FinTech accents: Electric Royal (`#1E56A0`), Ethiopian Mint/Emerald (`#10B981`), Telebirr blue (`#0072BC`), CBE Birr purple (`#6C2D82`).
  - Custom elevation: `shadow-floating`, `shadow-card-elevated`, `shadow-btn-primary`, `shadow-navy-glow`.
- **Global CSS Utility Classes (`index.css`)**:
  - `.fintech-num`: Monospace tabular figures with tracking and font-weight presets.
  - `.bg-hero-aurora`: Imperial Navy mesh gradient with radial royal blue glow.
  - `.glass-navbar` & `.glass-card`: Translucent surfaces with `backdrop-filter: blur(12px)`.
  - `.payoneer-table-row`: 56px rows with hover state elevations.
- **Brand Identity Component**: `frontend/src/components/common/SchoolPayLogo.tsx` featuring glowing multi-tier graduation cap + radiant Birr coin + bilingual Amharic micro-label `ስኩልፔይ`.
- **Component Upgrades (`frontend/src/components/common/`)**: 100% backward prop-compatible enhancements to `Button`, `Card`, `Badge`, `Input`, `Modal`, `Skeleton`, `EmptyState`, and `PaymentMethodBadge`.

### Agent 3 — Public Landing Page & Split-Screen Auth
- **Public Landing Page (`frontend/src/pages/LandingPage.tsx`)**:
  - Route: `/` with sticky `.glass-navbar`, hero with aurora mesh gradient, live interactive payment simulator with instant receipt preview, Ethiopian FinTech trust bar (Telebirr, CBE Birr, NBE compliance), Bento value pillars, FAQ accordion, and footer.
- **Split-Screen Authentication & Onboarding**:
  - `LoginPage.tsx` (`/login`): 50/50 split layout. Left panel features Imperial Navy brand story, trust badges, and parent testimonials. Right panel preserves Admin vs. Parent tabs, rate-limit (HTTP 429) banners, `LanguageToggle` (`EN` | `አማ`), phone validation, and Zustand auth flows.
  - `SchoolRegistrationPage.tsx` (`/register`): 50/50 split layout with left perks banner and right registration wizard.
- **Routing (`App.tsx`)**: Updated routes without breaking any protected route guards.

### Agent 4 — Authenticated Portal Shells & Dashboard Refinements
- **Portal Shell Layouts**:
  - `AdminLayout.tsx`: 240px Imperial Navy sidebar (`bg-navy-900`), school custom branding card with `"Powered by SchoolPay"` micro-badge, rounded-xl active nav pills, user profile footer, and 64px sticky `.glass-navbar` with `NotificationBell`.
  - `ParentLayout.tsx`: `.glass-navbar` header with `SchoolPayLogo`, student profile pill, `LanguageToggle`, and frosted mobile wallet bottom navigation bar.
- **Dashboard & Payment Views**:
  - `AdminDashboardPage.tsx`: 4 Payoneer-style KPI balance cards with `.fintech-num` numerals, `.bg-hero-aurora` revenue card, Bento Recharts card, and 56px `.payoneer-table-row` recent payments table.
  - `SuperAdminDashboardPage.tsx`: `.fintech-num` system telemetry metrics, `.bg-hero-aurora` platform subscription banner, and 56px schools directory table.
  - `AdminPaymentsPage.tsx`: Payoneer FinTech filter toolbar, `.fintech-num` totals, and 56px transaction rows with payment rail badges.
  - `ParentHomePage.tsx`: Mobile wallet balance banner with `.bg-hero-aurora`, `.fintech-num` amounts, elevated student fee cards, and quick pay actions.
  - `ParentPayPage.tsx`: Interactive Telebirr (`#0072BC`) & CBE Birr (`#6C2D82`) payment selector cards with authentic brand styling and `.fintech-num` payment summary.
- **Verification**:
  - TypeScript strict compile: 0 errors (`npx tsc -b && npm run build`).
  - Backend integration test suite: 31/31 passed (`./mvnw test -q`).

### Kinetic Motion & Interactive Re-Engineering
- **Audited Payoneer Keyframes (`docs/payoneer-design-spec.md` Section 7)**:
  - Extracted Payoneer's keyframe choreography: `bl-logo-ticker-scroll`, `ball_move`, `ball_move_reverse`, `bl-why-float-bob`, `steps-highlights-scroll-cue`, `ripple-cta-wave`.
- **Reusable Motion Library (`frontend/src/components/common/Motion.tsx`)**:
  - `<RevealOnScroll>`: Zero-dependency `IntersectionObserver` viewport reveals with cubic-bezier(0.16, 1, 0.3, 1) easeOutExpo transforms.
  - `<AnimatedCounter>`: `requestAnimationFrame` ease-out-expo numeric counters for financial metrics.
  - `<InteractiveTiltCard>`: Real-time 3D mouse perspective tilt ($6^\circ$) + dynamic radial cursor spotlight glow.
  - `<InfiniteMarquee>`: 60fps CSS linear tickers with pause-on-hover and gradient mask edges.
- **Interactive Upgrades to `LandingPage.tsx`**:
  - Living Hero Aurora: 3 drifting gradient mesh orbs (`animate-blob`, `animate-blob-delayed`, `animate-blob-slow`).
  - Hero Mockup: 3D `<InteractiveTiltCard>` with live ticking numbers (`<AnimatedCounter>`), smooth fill progress bar, and real-time cycling simulated transaction stream (cycles every 3.5s with slide+fade).
  - Floating settlement badges: `animate-float-slow` (Telebirr) & `animate-float-delayed` (CBE Birr).
  - Dual-row `<InfiniteMarquee>` gliding payment rails and security badges.
  - 12-Column Bento grid with `<InteractiveTiltCard>` and micro-animations (growing charts, auto-flipping bilingual `PAID ✓` / `ተከፍሏል ✓` badge, SMS dispatch indicator, and dynamic receipt color swatch picker).
  - Interactive auto-advancing 3-step "How It Works" stepper with 5-second animated progress timer and morphing right-hand UI preview cards.
  - Scroll-triggered metric counters and pricing reveal.
- **Kinetic Polish to `LoginPage.tsx` & `SchoolRegistrationPage.tsx`**:
  - Dynamic right-hand `.bg-hero-aurora` panel animations with `<InteractiveTiltCard>`, animated counters, and drifting mesh orbs.
- **Verification**:
  - Clean TypeScript strict build: `0 errors` (`npx tsc -b && npm run build`).
  - Live 60fps browser verification passed for all streams, marquees, and steppers.

## Known Issues & Fixes Applied
- JAVA_HOME must be set manually in each PowerShell session:
  $env:JAVA_HOME = "C:\Program Files\Java\jdk-25.0.2"
  $env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
- Database hosted on Supabase PostgreSQL (multi-tenant schema)
- VITE_API_BASE_URL properly configured via import.meta.env with localhost fallback and .env.production / build-args
- CORS must include both port 5173 and 5174 — 
  Vite sometimes uses different ports
- JWT access tokens expire after 15 minutes; silent refresh automatically rotates via 7-day HttpOnly refresh cookies
- PowerShell loses variables between sessions — 
  always re-login at start of each test session

---

## Files to Never Commit
- backend/.env (contains Supabase credentials)
- frontend/.env (contains API URL)
Both are in .gitignore — verify before every commit.

---

## How to Use This File
When starting a new agent session:
1. Open this file
2. Copy entire contents
3. Paste at the start of your agent prompt
4. Add your specific task after it
5. The agent now has full context and can continue immediately
