# SchoolPay — Personal Data Protection & Privacy Architecture

> [!NOTE]
> This document is an honest technical architecture summary for internal engineering and governance. It does **not** constitute formal legal advice.

---

## 1. What Personal Data SchoolPay Stores

| Data Category | Specific Fields | Subject | Sensitivity | Purpose |
|---|---|---|---|---|
| **Student Identity** | Full name, Grade/Section, Student ID | Children (Minors) | **High** | Identification on class rosters and receipts. |
| **Parent Identity & Contact** | Mobile Phone (`09...`/`07...`), Parent Full Name | Parents / Guardians | **High** | Account login (Phone + PIN), payment SMS alerts, fee reminders. |
| **Authentication Credentials** | BCrypt PIN hash (parents), BCrypt Password hash (admins), Refresh Tokens (hashed/cryptographic random) | Parents, Admins | **Critical** | Portal authentication and session rotation. |
| **Financial Records** | Payment amount, payment method (Cash/Telebirr/CBE), gateway transaction reference (`txRef`), receipt number (`SP-YYYY-XXXXXX`), timestamps | Parents, Schools | **High** | Statutory accounting, audit trails, and bank reconciliation. |
| **Audit Logs** | Caller role, actor ID, masked phone, IP address, user-agent, action diffs | School Staff, Admins | **Medium** | Fraud prevention, security investigation, and tenant isolation accountability. |

---

## 2. Where Data Flows & External Destinations

| Destination | Data Sent | Protection / Encryption Standard |
|---|---|---|
| **Supabase PostgreSQL (Primary DB)** | Full records, encrypted at rest by cloud provider | TLS 1.3 in transit. Session-pooler isolation. Flyway schema with tenant isolation and Row-Level Security (RLS) support. |
| **Off-Site Backups (Backblaze / Spaces)** | Full database dump (`pg_dump -Fc`) | **Asymmetric `age` encryption (X25519)** performed locally on droplet before upload. Private key is strictly offline (never on server). |
| **Error Tracking (Sentry)** | Exception classes, stack traces, system tags | **Zero PII policy**: `sendDefaultPii=false`. `SentryEventScrubber` filters out Ethiopian phone numbers, JWTs, PINs, passwords, and names. Tags are restricted to numeric `schoolId`, `role`, and `requestId`. |
| **SMS Gateway (Africa's Talking)** | Parent mobile number, student first name, fee amount | HTTPS API. Transmitted solely for dispatching requested payment confirmation and reminder SMS messages. |
| **Payment Gateways (Telebirr / CBE)** | Transaction reference (`txRef`), payment amount | Redirect URLs / server-to-server webhook callbacks. No child demographic details or passwords ever sent. |

---

## 3. Implemented Retention & Cleanup Policies

Only retention periods currently implemented in the codebase are listed below:

- **Access Tokens (JWT)**: Expire after **15 minutes** (in-memory verification).
- **Sessions** expire after 15 minutes of inactivity or 12 hours from sign-in. Daily cleanup at 02:00 UTC removes expired sessions, expired guardian recovery digests and expired staff factor replacements. Rotated digests support replay detection until the session cutoff.
- **Guardian verification** ends when the guardian phone changes on either record, the student changes school, or either account is deactivated. Restoring the old number or reactivating the account leaves the student unlinked. A director must verify the relationship again and record a new LINK with an evidence reference. Keep names and phone numbers out of that reference. Student creation audit entries record the student ID, and guardian name and phone changes record only which fields changed.
- **Login Attempt Logs**: Purged daily after **30 days** by `cleanupLoginAttempts()` at 03:00 UTC.
- **Audit Logs**: Retained permanently in `audit_logs` (immutable append-only table).
- **Payment Status History & Webhook Events**: Retained permanently for accounting and audit reconciliation.
- **Database Backups**:
  - Daily archives: Kept for **7 days**.
  - Weekly archives: Kept for **4 weeks**.
  - Monthly archives: Kept for **6 months**.
  - Older archives automatically pruned from remote storage.

---

## 4. Open Items for Legal Review (Ethiopian Law)

Before commercial operations at scale with multiple private schools:

1. **Ethiopia's Personal Data Protection Proclamation**:
   - Review compliance with the draft/enacted Personal Data Protection Proclamation of Ethiopia regarding registration as a data controller/processor.
2. **Minors' Data Consent**:
   - Confirm whether schools' enrollment agreements provide legal consent for SaaS processing of student names, or whether SchoolPay must provide a explicit parent consent checkbox during initial registration.
3. **Data Localization Requirements**:
   - Verify whether national banking regulations (National Bank of Ethiopia - NBE) or cybersecurity directives require financial transaction logs or database replicas to reside physically within Ethiopian territory.
4. **Third-Party Processor Agreements**:
   - Execute Data Processing Addenda (DPA) with Africa's Talking and cloud infrastructure providers.
