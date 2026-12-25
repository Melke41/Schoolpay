# SchoolPay security release | V22 and V23

**Decision — ready for a supervised demonstration with synthetic records. Keep live collections off.** The work covers all eight implementation priorities. The ten areas below distinguish local verification from evidence still required at the school and hosting provider.

## Before upgrading

1. Stop writes and save an encrypted database snapshot. Record counts of active staff, linked students and pending collections. Verify the snapshot in an isolated environment.
2. Review the staff list. V22 assigns the active school administrator with the lowest ID as director and places other school staff in the cashier profile. Platform administrators retain their platform role. Verify that first director with the school before granting access. A school without active staff needs administrator provisioning.
3. Provision a unique, random 32-byte Base64 value for `STAFF_MFA_KEY` using a secret manager. Keep a separately controlled recovery copy. Preserve this value across deployments. Generating a different key makes enrolled authenticators unreadable. Keep JWT signing, backup encryption and MFA keys separate. Production and staging require staff MFA. Local development can opt in with `STAFF_MFA_REQUIRED=true` and a dedicated test key.
4. Follow the [database role procedure](rls-activation.md). Apply the migrations and release the matching API and web client together. V22 revokes pre-upgrade sessions. Users must sign in again.
5. V23 moves earlier guardian associations into a restricted review queue and disconnects them from student access. Directors must verify each relationship. Tell the school before the upgrade and allow time for verification. Confirm correct guardians before sending any student-specific communication.
6. Reject deployment if the identity, database, payment reconciliation or restore checks below fail. A code-only downgrade cannot restore the previous relationships safely.

## Eight implemented priorities

| Priority | Working behavior | Operator check |
|---|---|---|
| S1 · Staff identity | Password plus a time-based authenticator in staging and production. Enrollment expires after ten minutes. Confirmed secrets use AES-GCM. Eight single-use recovery codes are stored as digests. | Supervise first enrollment. Verify the staff member in person and store recovery codes offline. An unused recovery code still requires the password. |
| S2 · Permissions | The API enforces staff access. The director can assign a profile or end another staff member’s sessions. Profile changes revoke active sessions. | Create separate named accounts. Give at least two people independent review duties. |
| S3 · Sessions | Browser memory holds access tokens and student records. An HttpOnly cookie rotates on refresh. A tab stores a session identifier for reload. The server checks expiry and revocation on authenticated requests. | Verify the 15-minute idle limit, 12-hour maximum, current-device sign-out and sign-out everywhere. New tabs may require a new sign-in. |
| S4 · School boundaries | Scoped school transactions assume a restricted PostgreSQL role. New school tables use row policies. The dashboard reports privileged database connections to platform staff. | Complete the hosted-role review for transactions, workers and cross-school guardians. |
| S5 · Financial review | Full-principal digital refunds and cash reversals require a paid record, a case reference and an independent reviewer. The original cash recorder cannot approve. A pending or approved case blocks a second request. | Approval records permission only. The payment remains paid. No provider transfer, balance adjustment, receipt cancellation or fee reversal occurs. |
| S6 · Guardian access | Registration and login grant no access by phone match alone. A director records confirmation against the registered phone and student ID. Unlinking or changing the student contact revokes prior access. | Check the school’s original guardianship record. Keep proof in the school’s controlled records. Enter only an opaque reference in SchoolPay. |
| S7 · Operations | Device lists, enrollment counts, failed sign-ins over 24 hours, failed or uncertain receipt jobs, correction decisions and recent school activity come from the database. | Directors inspect school activity. Platform staff review aggregate counts. Assign an on-call owner and rehearse escalation. |
| S8 · Recovery | The restore script invalidates recovered sessions and checks guardian consistency, independent decisions and new school policies. Production Compose requires an MFA key. | Test off-site retrieval, MFA key custody, point-in-time recovery and rollback on the hosting provider. |

## Day-to-day permissions

| Operation | Cashier | Accountant | Director |
|---|---|---|---|
| View students and payments, record cash, submit the daily close | Yes | Yes | Yes |
| Request a payment correction | Yes | Yes | Yes |
| Review another person’s correction or daily close | No | Yes | Yes |
| Create fees and view additional reporting | No | Yes | Yes |
| Manage staff, guardians, school settings and student changes | No | No | Yes |

Open **Security** from the school sidebar, platform sidebar or parent header. The corresponding routes are `/admin/security`, `/superadmin/security` and `/parent/security`. High-impact actions on the school security page require re-entry of the current password. An authenticated role check runs on the server. Directors cannot change their own role. Staff see their own device sessions. The school activity list displays the 30 most recent security changes.

## Ten release gates

| Area | Evidence available | Required before live use |
|---|---|---|
| Authentication | Enrollment, standard authenticator vector, recovery use and production configuration checks | Supervised first enrollment, documented lost-device process, factor replacement and stronger guardian account recovery |
| Authorization | Cashier permissions, assignment changes and immediate session removal | School sign-off on named roles and review of every privileged workflow |
| School isolation | PostgreSQL row policies, grants, transaction-local role switching and two-school tests | Separate migration and runtime identities, deployed pool and background job checks |
| Payment integrity | Existing provider simulations, receipt checks and independent correction authorization | Merchant credentials, provider test acceptance, settlement reconciliation, duplicate handling and limits |
| Financial accountability | Immutable school-role request and decision records, separate reviewers and unchanged original payment | Actual refund or reversal posting with evidence, fee treatment and revised statements |
| Sessions | Rotation, digest storage, device sign-out, role revocation, idle expiry and reload checks | HTTPS cookie and origin behavior on real domains, concurrent tabs and school devices |
| Privacy | Removed persisted browser identities and automatic phone linking, explicit rechecks | Approved guardian verification procedure, retention and deletion schedule, review of SMS and exports |
| Monitoring and incidents | Database-backed activity, failed access and delivery counts | External alerts, tested escalation, response owner and independent log retention |
| Backup and recovery | Local encrypted restore, session invalidation and integrity queries | Off-site storage, separately controlled MFA key recovery, measured recovery time and data loss |
| Production readiness | Startup guards, migrations and automated regression checks | Staging rehearsal, independent review, school approval, merchant and applicable regulatory sign-off |

## Incident actions

- **Lost staff device.** Sign out everywhere from another device or have a director revoke the staff sessions. For suspected credential compromise have the platform operator disable the account. Preserve the case reference and timestamps. Revoke the compromised authenticator through an approved identity recovery process before restoring access. There is no self-service factor reset.
- **Incorrect guardian.** Remove the link immediately, stop related communications and document the affected records. Verify the correct guardian independently before relinking. Escalate potential disclosure to the school’s privacy owner.
- **Disputed payment.** Preserve the original payment ID, provider record and close. Open a correction request with a case reference. A different authorized reviewer checks the supporting evidence. Keep settlement on hold until the provider and the school ledger agree.
- **Restore or outage.** Pause collections and automated delivery, preserve the last known good state, restore to an isolated database, revoke sessions, validate credentials and reconcile provider activity after the restore point. Resume only after independent sign-off.

## Verification references

- [Staff identity and review integration tests](../backend/src/test/java/com/schoolpay/service/StaffIdentityIT.java) exercise real HTTP handlers and PostgreSQL with synthetic records.
- [Session tests](../frontend/src/store/authStore.test.ts) cover reload and removal of legacy browser data. [Login tests](../frontend/src/pages/auth/LoginPage.test.tsx) cover enrollment and recovery-code acknowledgement.
- [Recovery drill](../scripts/backup/restore-test.sh) requires the V28 journal and V26 guardian policies or their compatible successors. See the [backup guide](backup-restore.md) for isolation and key handling.
- [Schema evidence](evidence/schema-snapshot.txt) describes the migrated database. A successful local run does not establish live provider, hosting or legal readiness.

## Local verification record

| Check | Result | Scope |
|---|---|---|
| Backend | 433 passed, zero skipped | Java 21, compilation target 17, embedded PostgreSQL 16 |
| Web | 53 tests passed, lint and production build passed | Includes enrollment, session reload, in-memory identity and recovery-code acknowledgement |
| Browser | 10 selected journeys passed | Chromium with mocked services. Includes the parent checkout, Amharic mobile flow, school and platform workflows and director review dialog |
| Upgrade | Passed | Migrated a synthetic V21 database through V23. Verified that the old session was revoked and the earlier guardian relationship required rechecking |
| Recovery | Passed | Restored an age-encrypted dump into a fresh PostgreSQL database using local rclone. Verified one enrolled test authenticator before and after recovery with the same separate test key, zero live sessions and all four new school policies |

Reproduce the application checks with `bash mvnw test` in `backend` and `npm run lint && npm run build && npm test -- --testTimeout=15000` in `frontend`. The selected browser run uses the following command from the repository root with the local development server on port 5176.

```bash
E2E_BASE_URL=http://127.0.0.1:5176 E2E_CHROME_PATH=/usr/bin/chromium node e2e/run-e2e.mjs --ids=T4-01,T4-02,T4-03,T4-04,T4-05,T4-06,T2-F5-1,T2-F9-1,T1-F7-5,T4-11 --skip-build-gate
```

The recovery fixture contained no real children, money or merchant credentials. The local identity drill did not exercise financial recovery at scale, loss of the MFA key, off-site access or the production recovery time objective.

## Subsequent security and infrastructure review through V34

The earlier results describe the previous baseline. See [the current verification summary](agents/BOARD.md#handoff-for-owner-inspection), [lead review](agents/LEAD-REVIEW.md) and [owner walkthrough](agents/INSPECTION.md) for the pending change set. The full test run includes enrollment and recovery, scoped database permissions, correction approvals, principal journal integrity, guardian revocation, incidents and health probes. Restore testing used an isolated encrypted archive through V31. Repeat the restore against the final release and hosting environment before launch.
