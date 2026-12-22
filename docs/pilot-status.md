# SchoolPay · Ten-phase delivery register

See the [V23 security rollout](security-rollout.md) for current access changes, migration effects and deployment gates. The verification record below describes the earlier V21 pilot.

**Decision — proceed with a synthetic demonstration. Keep live collection off.** The engineering checks below cover local software behavior. No merchant, school, legal or commercial acceptance has been inferred. This register supersedes earlier launch scores.

## Phase decisions

| Phase | Current evidence | What remains and who verifies it |
|---|---|---|
| 1 · First school | One prospective school reported. The demonstration covers a guardian, finance desk and reviewer. | Founder and director confirm the signatory, cashier, reviewer, baseline hours, enrollment, normal billing calendar and withdrawal rights in writing. |
| 2 · Payment model | Provider adapters and sandbox flows. Configurable fee payer rules. Online initiation can be paused. | Founder, counsel and provider agree who holds funds, merchant identity, KYC, settlement account, fees, disputes, refunds and liability. No live provider was tested. |
| 3 · Financial traceability | Confirmed collections, exact decimal comparison, charge linkage, cash variance, batch deposits, immutable revisions for the restricted role and independent approval. [Procedure](day-close.md) | Accountant validates real statements and bank deposits. Engineering still needs linked refund and reversal approvals, automatic reopening of changed closes, multi-day settlement, versioned fee schedules and a durable expiring quote and consent record. |
| 4 · Reliability | State transition checks, pending recovery, persisted receipt jobs, bounded retries and uncertain-delivery review. | Engineering tests crash recovery under load, alerting and provider delivery reports. Complete checkout component extraction and assisted resolution of failed deliveries. |
| 5 · Usability | English and Amharic demo, partial payment, sample receipt, daily ledger export, review queue and pricing calculator. | Finance team tests the English-only close form. Add reviewed Amharic staff copy, verify assistive technology, budget phones, large text and intermittent connectivity. |
| 6 · Data protection | School-scoped close and receipt records, separate reviewer, restricted-role audit protections, reduced telemetry and mail logging. | Confirm restricted DB role in staging. Agree retention, family correction process, guardian verification and cashier/accountant/director roles. Complete staff MFA, independent assurance and local legal review. Existing school administrators still share broad permissions. |
| 7 · Offer | Trial and prorated enrollment billing, fee calculator, bilingual offline training. [Rules and costs](enrollment-and-demo.md) | Founder validates price against support costs, tests willingness to renew, chooses a cleared brand and obtains approval of terms. |
| 8 · Delivery and recovery | V21 migrations, CI training artifact, pause switch, encrypted synthetic restore and refusal of a nonempty target. | Operations needs staging deployment, credential rotation, monitoring, independent backup location, tested continuous recovery, coordinated rollback and capacity evidence. |
| 9 · School pilot | Reproducible offline exercise and acceptance checklist below. | After approval, run one supervised fee cycle in parallel with the existing ledger. The school decides whether to continue. |
| 10 · Repeatability | Price formula and measurement method. | Verify paid renewal, acquisition cost, support burden and contribution across further schools. No market-share or profitability claims. |

## Verification record

| Check | Observed outcome | Limitation |
|---|---|---|
| Spring Boot and PostgreSQL | 430 tests passed, zero skipped. Includes two-school scope, reviewer separation, revisions, cutoff, batch differences, retry handling and pause behavior. | Embedded PostgreSQL 16, no live banking. |
| Frontend | Lint, production build, 51 tests and nine selected browser journeys passed. | The nine journeys use mocked responses. |
| Running sample app | School login, report, review queue and comparison returned HTTP 200. A statement-only row blocked approval. No horizontal overflow at 360 px. | No real school records or banking. A development WebSocket warning was observed. Live updates remain unverified. |
| Offline demo | Three screens, two languages, six widths. Tested partial payment, delayed confirmation effect, pricing and horizontal overflow with networking disabled. | The managed browser restricted file navigation. The check loaded the built HTML content into Chromium. No Ubuntu device test. |
| Recovery | A separate PostgreSQL 16 instance restored an age-encrypted V21 public-schema dump via local rclone. Payment IDs, status, amounts, references, charge links and receipt job state matched. A repeat attempt refused the populated target and left records unchanged. | Two synthetic transactions, ETB 600 paid and ETB 800 pending, one uncertain job. No closed-day records in the dump. This did not exercise remote storage or measure production RTO or RPO. |

## Five-minute school walkthrough

1. Open the offline HTML in a browser. Choose a class and month. Delay confirmation and ask the parent what to do next. They should wait and check the existing attempt. Confirm once, inspect the balance and download the sample receipt.
2. Reset and try ETB 800. Switch grade and return. The class retains the example while the file stays open. Switch to Amharic.
3. Open Day close. This is an independent worked example. Check ETB 600 in cash and ETB 2,200 in the bank. Uncheck Chaltu's confirmation. The ledger should flag an ETB 800 difference. Ask the cashier which source document to check.
4. Open School pricing. Enter the actual active enrollment and staff costs. Compare the time needed to cover the subscription with hours staff actually spend on reconciliation.
5. In the connected sandbox, use **Reports → Daily collections**. Follow the [review procedure](day-close.md) for a separate maker and reviewer. The offline file never connects to this database.

## Gates before moving money

- **Provider and finance.** Use an approved test merchant. Capture evidence for a success, decline, duplicate callback, partial payment, late success, reversal and refund. For each record link the school, charge, provider reference, payment, bank batch and receipt. Require zero unexplained differences. Keep live mode off until the bank and school sign off.
- **Privacy and access.** Use a restricted database connection and synthetic schools. Verify the deployed role matrix, removal of departed staff, parent relinking, shared-device logout, download handling, breach response and retention. Confirm deletion rules for backups. Obtain independent review.
- **Operations.** Rehearse a release and rollback on staging. Confirm monitoring for stale pending payments, review backlog and failed or uncertain notices. Restore a representative backup with the worker stopped. Verify recovery within 60 minutes and no more than five minutes of data loss. Daily dumps alone cannot meet this target. Run twice expected load for 60 minutes and five times for five minutes, measuring internal reads separately from providers. The plan targets p95 below 500 ms and errors below 0.5%.
- **Pilot stop conditions.** Freeze intake on a suspected duplicate financial effect, a cross-school disclosure, a missing confirmed payment, an unexplained settlement variance or loss of recovery capability. Preserve evidence and pending references. Assign a named incident lead and school contact. Require finance and operations approval to resume.

## Pilot measurement sheet

For each fee cycle retain a dated record with school code, observer, source, baseline and observed value. Do not include names or bank details.

| Measure | Calculation or record |
|---|---|
| Completion | Families with a verified payment divided by families attempting payment, counting each family once |
| Cash and bank | Opening cash plus receipts minus documented transfers versus counted closing cash. Match each bank batch separately. |
| Effort | Staff minutes reconciling, correcting exceptions and answering families. Separate onboarding from recurring effort. |
| Reliability | Unexplained differences, repeat financial effects, oldest pending item, unresolved reviews and uncertain notices |
| Commercial result | Subscription and contracted service revenue minus messaging, support labor, hosting, allocated onboarding, tax and provider costs borne by SchoolPay |
| Decision | Named school approver, renewal price, objections, decision date and any outstanding blockers |

## Reproduce

Use the repository Java and Node prerequisites. Python Playwright is needed only for the optional standalone browser check. Set E2E_CHROME_PATH when using a system Chromium installation.

```sh
(cd backend && bash mvnw test)
(cd frontend && npm ci && npm run lint && npm run build && npm test && npm run build:demo)
python3 scripts/check-offline-demo.py
```

See the [selected mocked journeys](verified-checkout.md), [restore drill requirements](backup-restore.md) and [migration checklist](enrollment-and-demo.md). V20 and V21 extend the V18 and V19 checklist. Record the actual release commit, image digests, configuration, database version, rollback build, approver and evidence location before promotion.
