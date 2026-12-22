# SchoolPay engineering handoff

This local branch starts at 44ccaf4. It is for internal demonstrations with synthetic data. Each item below is partial progress toward the ten-phase plan. A passing test suite does not establish commercial or regulatory readiness.

| Phase | Delivered | Next acceptance evidence |
| --- | --- | --- |
| 3 · Payment accounting | Compare expected amounts with server calculations. Show daily collections by method and explain the cash difference. | Match a provider statement and bank deposit to individual school payments. Account for provider fees, reversals and unmatched items. |
| 4 · Reliability | Keep pending attempts visible. Reject conflicting attempts. Verify the returned reference before showing a receipt. | Exercise timeouts, late confirmations and abandoned attempts in an authorized provider sandbox. Establish an operator resolution procedure. |
| 5 · Family and school experience | Simplified entry paths, interactive payment example, mobile checkout, history filters and a finance report. | Observe a parent recover from a lost connection and a cashier close a day. Review Amharic wording with native speakers and test assistive technology on actual devices. |
| 6 · Privacy | Retire the old offline parent API cache, clear in-memory queries on account changes and redact more URL fields in error reporting. | Verify upgrades on shared devices. Review data retention, support access, consent and logging with the school. |
| 7 · Offer | Present a 30-day trial and ETB 1,500 base through 250 active students plus ETB 5 per additional active student with an enrollment calculator. Remove unsupported claims. | Approve terms, fees and branding. Keep the published defaults aligned with billing configuration. |
| 8 · Delivery | Add lint to CI and update functional browser checks. | Rehearse deployment, monitoring, rollback, database restore and peak traffic in staging. |

## Internal demo

1. Follow the [interactive demo and billing checks](enrollment-and-demo.md) in both languages. Confirm that 650 active students cost ETB 3,500 per full month on the standard plan.
2. Use a test parent and review the child, fee period, principal and final amount. Interrupt confirmation. A pending payment should be available in History for another status check. Never instruct a parent to pay again solely because confirmation is delayed.
3. With test school staff, open Reports and select the collection day. Compare the cash drawer with the cash row, then export the CSV. The cash comparison stays local until staff [submit a revision for review](day-close.md).

## Release contract

Deploy the web app and API together. Initiation requires both expectedPrincipalAmount and expectedGrossAmount in ETB. The server recalculates the figures for Chapa, CBE and Telebirr. Stale totals or an incompatible pending attempt produce a conflict. Refresh the quote or check History according to the message. Old clients without amounts must reload. Confirm old service workers have retired before enabling payments. If reverting, pause new initiations, preserve pending references and callback processing, and restore a matched frontend and API version. The original checkout change required no migration. The current branch also needs migrations V18 through V21.

Parent history defaults to paid records. The new client opts into pending records and applies student and billing-period filters before pagination. Pending entries are excluded from daily collections.

GET /api/admin/reports/daily-collections?day=2026-01-01 uses the signed-in school and a Gregorian date in Africa/Addis_Ababa. The query covers local midnight up to the next midnight, excluding the endpoint. Existing paidAt values must use a consistent JVM storage time zone. Check that assumption against historical records before changing the JVM zone. The report sums currently PAID records. Later status changes can change historical totals. Gross collections are distinct from net bank deposits.

## Reproduce locally

Use the repository prerequisites, a local test database configuration and synthetic records. Run the following from the repository root after installing dependencies.

```sh
(cd backend && bash mvnw test)
(cd frontend && npm ci && npm run lint && npm test && npm run build)
(cd frontend && npm run dev -- --host 127.0.0.1 --port 5176 --strictPort)
```

In another terminal, set E2E_CHROME_PATH to your Chromium executable. These selected workflows use the development build and mocked API responses.

```sh
E2E_BASE_URL=http://127.0.0.1:5176 E2E_CHROME_PATH=/usr/bin/chromium node e2e/run-e2e.mjs --ids=T4-01,T4-02,T4-03,T4-04,T4-05,T4-06,T2-F5-1,T2-F9-1,T1-F7-5 --skip-build-gate
```

## Remaining decisions

The first school and its approval process belong to phase 1. Merchant authorization, settlement instructions and responsibility for disputes belong to phase 2. An actual supervised school pilot and repeatable sales evidence belong to phases 9 and 10. Keep live methods disabled until the relevant contracts, operational checks and end-to-end evidence exist.
