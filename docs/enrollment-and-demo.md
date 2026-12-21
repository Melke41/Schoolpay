# SchoolPay pilot guide

## What a school can try

Open /#demo and choose a class and month. Delay confirmation and check both the family view and school ledger. Confirm once and download the sample receipt and whole-class CSV. Try a failed payment, part payment, discount and cash. Switch language and compare the Ethiopian month with its Gregorian dates. These examples use temporary, synthetic data. No bank transfer takes place.

On /plans, compare 250 students (ETB 1,500), 251 (ETB 1,505) and 650 (ETB 3,500) per full month. Change staff hours, wage and estimated time saved. The result values recovered staff time. It becomes a cash saving only if the school actually reduces spending. Test a processing charge separately and compare the parent's total and school proceeds. The simulator does not configure real fees. Use /trust to review payment status guidance.

## Billing rules and decisions to confirm

The standard rate is ETB 1,500 per month through 250 active students, plus ETB 5 per additional active student. A positive agreed fixed monthly price overrides the formula. New approvals get 30 days including the approval date in Addis Ababa. The first charge covers the remaining days of the Gregorian month after the trial, rounded half up to cents. For example, a trial through April 10 at 650 students leaves 20 of 30 days, or ETB 2,333.33.

At 08:00 Addis time each day the scheduler checks the current month. Enrollment, rate and service start are recorded at issuance. Enrollment changes affect the next invoice. A unique index limits each school to one invoice per month. Check missed prior periods manually after prolonged downtime. During a trial or before issuance, no new payment is due for the current period.

No parent surcharge is assumed by default. Confirm the provider agreement and applicable rules before enabling any charge. A platform administrator sets the rate and whether the school may select the payer. A permitted school administrator can switch who pays. Reload after a conflicting edit. The server checks policy version and records changes. Compare checkout, receipts and settlement records with the provider before treating reported fees as actual costs.

## Upgrade checklist

1. Back up the database and test restore on a staging copy. Resolve duplicate invoices with finance before V18. This query must return no rows.

   ```sql
   SELECT school_id, billing_year, billing_month, count(*)
   FROM subscriptions
   GROUP BY 1, 2, 3 HAVING count(*) > 1;
   ```

2. Review legacy trial dates, invoices issued during trial and custom contracts. V18 copies trial end dates for schools in TRIAL. Reconcile missing dates and historical invoices manually. Populate schools.fixed_monthly_rate for agreed exceptions before enabling issuance. Existing invoices keep their amounts.
3. V19 defaults payer choice to disabled. Review existing school and provider settings and all environment overrides, especially CHAPA_DEFAULT_FEE_PERCENT and CHAPA_DEFAULT_FEE_FLAT. New template defaults do not replace deployed values.
4. Release API and frontend together. Verify a trial, expired trial, fixed contract, invoice PDF, fee policy change and unpaid total in staging. Reconcile a provider statement with a deposit and test delayed confirmation, refunds and reversals before taking funds.

## One-school decision

Record actual staff hours, family completion rates, unresolved payments, support minutes and bank differences for a full fee cycle. Ask a cashier and parents to complete the tasks without coaching on their own phones. Review Amharic wording locally. Obtain explicit renewal interest at the calculated price.

For the company, subtract support labor, messaging, hosting, onboarding spread over expected paid months, taxes and any provider costs borne by SchoolPay from subscription revenue. Tuition collected belongs to the school. At 650 students the company has ETB 3,500 a month before costs. At ETB 2,500 tuition per student, absorbing even 1% on all ETB 1,625,000 would cost ETB 16,250. This is a hypothetical scenario, not a provider quote. Verify actual contracts, data protection, payment obligations and unit costs before launch.
