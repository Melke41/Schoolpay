# SchoolPay security and infrastructure inspection

This draft is based on `feature/verified-checkout` at `dd529d3`. Keep it local until the owner has inspected and approved the changes. Use synthetic accounts and simulated payments in a disposable database. Never put passwords, setup keys, recovery codes, tokens or real family information into the review notes.

## Walkthrough for the owner

1. Invite a staff member. Confirm a temporary password requires replacement, then complete authenticator enrollment with MFA enabled. Save the one-use codes offline. Replace the authenticator and verify that old sessions stop working.
2. Open **Security** as a school director. Assign a registrar and an auditor. Confirm the registrar can manage students and the auditor can view audit history. Neither should have payment controls. Change access duration and check that the affected user must sign in again.
3. Use two test schools and two guardians. Verify each account sees only its own records. Deactivate and reactivate a student. Confirm the guardian must be linked again.
4. Request a partial correction on a paid test transaction. Use a different reviewer who did not record the payment. Check that a second request cannot exceed the remaining principal. Old pending requests from before V27 require rejection and resubmission.
5. Run reconciliation as a platform administrator. Inspect the journal discrepancy count. Historical runs without a check display “Not checked”. The journal records original paid principal. Approval of a correction does not change balances, return funds, or post a refund.
6. Sign in on two devices and open two tabs on one device. Sign out in one tab and confirm the other tab follows. Verify the second device still works until revoked.
7. In the platform Security page, inspect incidents and record a synthetic case reference when resolving one. Confirm school accounts cannot access incident data.

## Before using real data or money

- Rehearse migrations on a protected staging copy. Check the database role prerequisites in [the isolation guide](../rls-activation.md), including which operations retain privileged database access.
- Verify separate production secrets, MFA, TLS, readiness, application rollback, protected backups and a timed restore in the actual hosting environment. Measure recovery time and expected data loss.
- Assign an on-call owner and verify incident delivery and escalation. The in-app panel alone cannot alert anyone while the service is offline.
- Complete sandbox and live-provider acceptance separately with authorized accounts. Establish a finance procedure for executing and reconciling refunds. Confirm legal retention and guardian access obligations with the pilot school.
