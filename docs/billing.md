# Billing: Context Tokens

ConteXtube holds the money side of Context Tokens (CT): Stripe Checkout, the Stripe webhook, plans, balances, holds and the ledger. Context Cloud Studio is where people sign in and where managed AI runs, so each wallet is keyed by the Studio user id. Studio's wallet page shows this data and sends people to Stripe through ConteXtube.

## Endpoints

All but the webhook accept only signed Studio requests: `x-ct-time` (milliseconds, within five minutes) and `x-ct-signature`, the hex HMAC-SHA256 of `time + "." + body`. The key is CT_BILLING_SECRET (32+ characters, set on both sides) or, by default, HMAC-SHA256 of the `studio:` secret in PUBLISH_KEYS with the label `context-billing-v1`. Studio derives the same key from CONTEXTUBE_PUBLISH_KEY, so no second secret is needed.

| Path | Body | Does |
| --- | --- | --- |
| `/api/billing/account` | uid, verified | Balance, held CT, plan, history, whether checkout is on |
| `/api/billing/reserve` | uid, verified, service, limit (≤ 1000), ref | Holds CT before a managed AI call |
| `/api/billing/settle` | uid, ref, cost | Charges the actual cost (0 for a failed call) and releases the rest |
| `/api/billing/checkout` | uid, verified, code, returnUrl | Stripe Checkout for a pack or plan, or `portal` for the billing portal. Return addresses must be on contextcloud.studio |
| `/api/billing/webhook` | Stripe event | Credits payments and renewals once, ends subscriptions, pauses spending on refunds and disputes |

Studio sends `verified: true` only for accounts with a verified email. A verified account gets 1,000 welcome CT once and 500 CT each month on the free plan. Holds left unsettled are released after 30 minutes. No payment is granted from a browser redirect.

## Configuration (Vercel project `contextube`)

- CT_STRIPE_KEY and CT_WEBHOOK_SECRET. A `sk_test_` key works only outside production. A `sk_live_` key works only in production with CT_LIVE_PAYMENTS=enabled.
- Stripe webhook endpoint: `https://contextube.ai/api/billing/webhook`, for payment_intent.succeeded, invoice.paid, customer.subscription.deleted, charge.refunded and charge.dispute.created. CT_WEBHOOK_SECRET is that endpoint's signing secret.
- Customer portal: cancellation at period end, no plan switching, discounts or prorations.
- The tables (ct_wallet, ct_ledger, ct_holds) are in db/schema.sql and are applied on build. Never drop them during a rollback. Disable new purchases before disabling the webhook.

## Tests

`DATABASE_URL=postgres://… npm run migrate && DATABASE_URL=postgres://… npx tsx --test tests/billing.test.ts`
