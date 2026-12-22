# Daily close and receipt operations

## Finance desk

Open **Reports → Daily collections** as a school administrator. Pick the Gregorian day in Addis Ababa. Count cash independently and enter the count, including zero. The table shows confirmed payments at the time of the query. Pending attempts stay out of the totals.

Expand **Reconcile deposits and close the day**. Download the current receipt ledger and check the allocations. Use only this school's confirmed receipts for the selected day. Paste comma-separated rows with no header, no quotes and no thousands separators. Each list accepts up to 5,000 rows. Keep names, account numbers, mobile numbers and card details out of all fields. The rows below illustrate the ten-phase plan's worked example.

**Statement rows** use method, SchoolPay transaction reference, family gross ETB, total withheld ETB and batch identifier.

```csv
CHAPA,EXAMPLE-A,1435.00,35.00,B1
CHAPA,EXAMPLE-C,820.00,20.00,B1
```

**Bank rows** use batch identifier, unique bank transaction reference and net deposit ETB.

```csv
B1,DEMO-BANK-1,2200.00
```

Enter the actual deductions on the statement once. The sample assumes the entire ETB 55 was withheld. Neither the sample percentage nor the sample method establishes provider pricing. If the ledger has different references, the example produces differences by design. Leave both lists empty on a cash-only day.

| Item | ETB |
|---|---:|
| Tuition billed to three students | 4,200 |
| Gross digital receipts | 2,255 |
| Cash received | 600 |
| Families paid | 2,855 |
| Deductions | 55 |
| Net digital deposit | 2,200 |
| Applied to tuition | 2,800 |
| Unpaid tuition | 1,400 |

Choose **Compare before saving**. Compare the bank evidence to the original statement, check IDs and amounts, and explain any difference. The preparer owns follow-up. Enter a reason and a review date. Saving appends a revision and audit event. A missing deposit can be recorded for investigation. Resolve differences by preparing a new revision. A duplicate transaction, reused bank reference on a different day or malformed row must be corrected before submission. Never fabricate rows to force a match.

A different active school administrator reviews the saved evidence and confirms the check before approval. If the school has only one administrator, approvals remain pending until a second authorized administrator is provisioned. No self-approval or platform override is provided. Reviewers must check source documents independently. The system compares entered evidence and cannot authenticate bank documents.

**Recheck after late events.** Approval covers the observed receipt list. It does not lock a posting period. Open the original day after a late confirmation, reversal, refund or allocation change. A changed list is flagged on read. Previously approved days do not automatically return to the open queue. Submit a correction with its own reason and approval. A revision never alters a payment, issues a refund or creates a new receipt.

Each batch must use one payment method, one school, one collection date and one bank deposit. Split deposits, cross-date settlement, multi-currency, chargebacks and netting against other liabilities require manual review. Bank references remain reserved for their original day, including after a correction. The server uses decimal amounts. Reports and exported files contain sensitive financial data. Limit access, prevent redistribution and agree a retention period with the school.

## API and operations

All endpoints below use the authenticated school's context under `/api/admin/reports/closes`. The active school administrator must belong to that school. Deploy V20 and V21 before the UI.

| Method and path | Effect |
|---|---|
| GET / | Latest unapproved revisions ordered by due date, using the base path without a trailing slash |
| GET /{day} | Current receipts, snapshot identifier, saved evidence, history and school-wide receipt job counts |
| GET /{day}?revision=1 | Read an earlier revision with its original comparison |
| POST /{day}/preview?snapshot=… | Compare without saving |
| POST /{day} | Recheck the snapshot and revision, save evidence and add an audit event atomically |
| POST /{day}/{id}/approve | Verify the latest unchanged, matched revision and record independent approval |

A conflict means refresh before acting. After an interrupted save, check history first. Snapshot comparison uses the current allocation and payment list. Keep the JVM storage time zone consistent with earlier paid timestamps. The operational day boundary is Africa/Addis_Ababa.

A PAID transition inserts a unique receipt notice in the same database transaction. A worker claims one job at a time per dispatch and checks the current linked guardian, phone, activity and SMS preference. The generic SMS directs the guardian to History without naming the child or amount. The existing email utility remains separate. No historical jobs are generated during migration.

| State | Action |
|---|---|
| QUEUED or SENDING | Wait for dispatch. A claim older than five minutes becomes uncertain on a subsequent worker pass. |
| ACCEPTED or SANDBOX | Provider acceptance or local simulation. Neither proves handset delivery. |
| RETRY or FAILED | Definite rejection retries after one and five minutes, with three attempts total. Review failed jobs with the operator. |
| UNCERTAIN | Check provider records before any resend. A timeout or worker interruption may have followed acceptance. |
| SKIPPED | Check guardian linkage, phone consistency, account status and preferences without overriding an opt-out. |

The worker does not automatically resend ambiguous attempts. A manual resend console and provider delivery callbacks are still outstanding. Receipt history remains the recovery path. Test SMS only in a provider-approved environment.

Set `PAYMENT_INITIATION_PAUSED=true` and restart all API instances to refuse new parent and subscription online checkouts with HTTP 503. Existing callbacks, history and local cash entry remain available. Suspend cash intake operationally if necessary. Restore the previous setting only after checking pending references, provider reconciliation and reviewer sign-off.

For rollback, retain V20 and V21 and all evidence. Pause intake, record pending references and undelivered jobs, stop dispatchers, then restore a matching frontend and API build. Older code can send immediate notices and cannot drain the queue. Resolve overlap before resuming delivery. Never roll back by dropping ledger tables.
