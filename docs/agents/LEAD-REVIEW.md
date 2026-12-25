# Independent engineering review

**Local integration — APPROVED for owner inspection on 2026-12-25. Production and real payments — HOLD for all twelve phases.** This review covers tracked changes and new files in the working tree based on `dd529d3`, including migrations V24–V28, V30, V31 and V34. The board reserves the remaining numbers. No release, commit, push or owner acceptance is implied.

## Phase decisions

Local decisions apply to the synthetic inspection described in [INSPECTION.md](INSPECTION.md). All twelve phases cleared the combined local regression gate. Owner acceptance remains pending.

| Phase | Local decision | Basis and limits |
|---|---|---|
| 01 Identity | APPROVE | Invitation expiry, replacement password and second-factor checks precede staff session issue. IdentityRecoveryIT exercises enrollment, replacement and single-use guardian recovery. Rehearse expired invitation reissue and loss of recovery material with support before pilot. |
| 02 Permissions | APPROVE | Compared the UI sections with SessionPolicy and controller authorization. Registrar and auditor have distinct allowlists. Access changes revoke sessions. Verify each profile in a real browser with separate accounts. |
| 03 Database | APPROVE | RowLevelSecurityIT covers empty scope, role reset and linked children across schools. The transaction aspect covers school service calls and read-only ParentService paths. Parent writes, jobs and callbacks retain privileged paths. Require the [runtime role review](../rls-activation.md). |
| 04 Corrections | APPROVE | Payment row locks, snapshot checks, recorder and requester exclusions and remaining principal checks agree with StaffIdentityIT. Reject and resubmit legacy pending requests. Approval authorizes review only. |
| 05 Journal | APPROVE | V28 posts a balanced pair with the payment and rejects edits. ReconciliationIT checks rollback and drift. Historical unchecked runs remain distinguishable. Reconcile historical refunds separately before migration sign-off. |
| 06 Sessions | APPROVE | Rotation retains the live row and revoked digest history. Refresh requires the session ID. Browser storage events target that session. Verify concurrent tabs and independent devices during owner inspection. |
| 07 Guardians | APPROVE | V30 detaches old links, revokes prior sessions and prevents automatic relinking. GuardianLifecycleIT and the revised audit assertions for redacted guardian changes passed in the rerun. |
| 08 Incidents | APPROVE | Platform authorization, aggregate signals and serialized resolutions are implemented. IncidentIT passed for both tenant roles after the parent fixture correction. External alert delivery remains unverified. |
| 09 Recovery | APPROVE | The coordinator reports an encrypted local restore. Reviewed session invalidation, guardian consistency and journal checks. Dry-run guard tests passed. Demonstrate offsite recovery, key availability, five-minute data-loss and sixty-minute recovery objectives before launch. |
| 10 Infrastructure | APPROVE | Rendered Compose checks passed for both profiles. Test and application profiles now import the same probe configuration. SecurityBoundariesIT passed and both development probes returned HTTP 200. Rehearse TLS, database failure, image startup and rollback on the target stack. |
| 11 Reliability | APPROVE | V34 targets sparse receipt failures. ReceiptFailurePlanIT passed on the combined schema. A synthetic plan cannot establish deadline capacity for 500 concurrent parents. |
| 12 Governance | APPROVE | CI compares the checkout inventory with JUnit reports. Both inventories passed. CI includes the paired rollback simulation and CD validates the prior image pair before restoration. Verify protected branches, required reviews and manual dispatch approvals independently. |

## Evidence and open gates

I inspected `git status --short`, `git diff` and the new source, test, migration and operational files. I ran the following from the repository root.

- `git diff --check` and `bash -n scripts/deploy-droplet.sh` exited 0.
- `python3 -B scripts/test-infrastructure.py` printed `Infrastructure configuration checks passed`.
- `bash scripts/backup/test-backup-key-refusal.sh` printed `Results: 4 passed, 0 failed.`
- `python3 -B scripts/test_release_evidence.py` ran 2 tests, OK after correction of the concurrent payment suite package.
- `python3 -B scripts/release_evidence.py frontend /tmp/gov-2.xml` verified 58 tests.
- `python3 -B scripts/release_evidence.py backend backend/target/surefire-reports` verified 457 tests across 90 suites. I compared the entire suite map against the coordinator’s `backend.json` and found an exact match.
- `bash scripts/test-deploy.sh` printed `Container readiness and paired rollback simulations passed`. The script substitutes a Docker fixture, fails each service in turn, checks that both previous images were requested and verifies the successful path.

I reviewed the final coordinator evidence in `/workspace/phase-evidence`. The first two backend runs identified an outdated audit assertion, an incident fixture error, a public endpoint snapshot change and missing test probe configuration. The combined run in `full3.log` passed all 457 tests with zero failures, errors or skips. In `probes.log`, development readiness included the database and liveness used application state. Both returned HTTP 200.

The frontend built successfully and passed 58 tests across 13 files in `web3.log`. Earlier browser failures cleared in `e2e4.log`, which passed all 10 selected journeys, including the calculator, registration and T4-11 director correction dialog. The new identity fixture supplies enrollment and recent sign-ins. These journeys use simulated API responses. In `browser-final.log`, the local school and platform security APIs returned HTTP 200 before and after refresh. The owner still needs to complete the full walkthrough.

**Production remains blocked.** In addition to the phase limits, verify frontend availability independently of backend readiness. The revised deployment script checks the image and health of both containers. The proxy health endpoint reports backend readiness. Require a working frontend and API, compatible rollback images and a database recovery plan. Keep collections paused until the owner inspects the candidate, operations verifies staging and incident escalation, and finance and privacy owners approve provider testing, settlement, refunds, guardian access and retention.
