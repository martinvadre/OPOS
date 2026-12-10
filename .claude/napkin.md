# Napkin Runbook

## Curation Rules
- Re-prioritize on every read.
- Keep recurring, high-value notes only.
- Max 10 items per category.
- Each item includes date + "Do instead".

## Execution & Validation (Highest Priority)
1. **[2026-12-10] Preview the built app on loopback**
   Do instead: after an OPOS change, rebuild and serve `npm run preview:local` at http://127.0.0.1:3000. Shop login is `admin` / `1234`. Restart the preview process when `server.js` changes, because that process keeps the server in memory.

## Domain Behavior Guardrails
1. **[2026-12-10] Subscription amounts live in Stripe**
   Do instead: read unit amounts from the Price and from `currency_options`. Do not hard-code 299, 2,990, 7.99, or 79 in application code or UI copy. The README may tell Martin which Prices to create.
2. **[2026-12-10] Format subscription money by whether it is whole**
   Do instead: use `formatStripeAmount` for plan prices and savings. A whole amount uses 0 fraction digits (฿598). Any other amount uses exactly 2 (฿598.50, $16.88).
3. **[2026-12-10] Checkout currency must be one the Price offers**
   Do instead: validate the requested currency against the fetched Price and return 400 for anything else. Pass the chosen currency on the Checkout Session. Show the THB/USD picker only when that Price has more than one currency.
4. **[2026-12-10] Billing stays off when Stripe env is missing or malformed**
   Do instead: hide billing and keep sales open. Log a startup warning for a malformed Stripe value or a trial length that is not a whole number from 0 to 730. Leave `OPOS_BILLING_ENFORCE` unset.

## User Directives
1. **[2026-12-10] Shop subscriptions are the allowed Stripe charge**
   Do instead: charge shops through Stripe Checkout and the Customer Portal. Do not start paid hosting, databases, or other plans. Put Stripe keys on Vercel Preview only until Martin says otherwise. Keep the billing pull request a draft.
