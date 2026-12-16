import { billingRoute, studioReturn } from "@/lib/billing/auth";
import { BillingError, wallet } from "@/lib/billing/store";
import { offer, stripe } from "@/lib/billing/stripe";

export const dynamic = "force-dynamic";

/** Starts Stripe Checkout (or opens the billing portal) for one verified Studio account. Credits arrive only through the webhook. */
export function POST(req: Request) {
  return billingRoute(req, async ({ uid: id, verified, code, returnUrl }) => {
    if (verified !== true) throw new BillingError("Verify your Studio email to buy Context Tokens.");
    if (typeof code !== "string") throw new BillingError("Invalid offer.");
    const uid = id as string;
    const url = studioReturn(returnUrl);
    const client = stripe();
    return wallet(uid, async (a) => {
      if (a.frozen) throw new BillingError("Billing paused.");
      if (code === "portal") {
        if (!a.customer) throw new BillingError("No billing account yet.");
        const s = await client.billingPortal.sessions.create({ customer: a.customer, return_url: url });
        return { url: s.url };
      }
      const o = offer(code);
      if (o.plan && a.subscription) throw new BillingError("Manage your subscription in the billing portal.");
      a.customer ??= (await client.customers.create({ metadata: { uid } }, { idempotencyKey: "ct-user-" + uid })).id;
      if (o.plan) {
        const existing = await client.subscriptions.list({ customer: a.customer, limit: 1 });
        if (existing.data.length)
          throw new BillingError("A subscription already exists. Refresh or open the billing portal.");
        const open = await client.checkout.sessions.list({ customer: a.customer, status: "open", limit: 100 });
        const pending = open.data.find((s) => s.mode === "subscription" && s.metadata?.app === "context-wallet");
        if (pending) {
          if (pending.metadata?.code === code) return { url: pending.url };
          await client.checkout.sessions.expire(pending.id);
        }
      }
      const metadata = { uid, code, app: "context-wallet" };
      const session = await client.checkout.sessions.create(
        {
          customer: a.customer,
          mode: o.plan ? "subscription" : "payment",
          success_url: url + "?paid=1",
          cancel_url: url,
          metadata,
          ...(o.plan ? { subscription_data: { metadata } } : { payment_intent_data: { metadata } }),
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: "usd",
                unit_amount: o.dollars * 100,
                product_data: {
                  name: o.plan ? "Context " + o.plan + " monthly credits" : o.credits + " Context Tokens",
                },
                ...(o.plan ? { recurring: { interval: "month" as const } } : {}),
              },
            },
          ],
        },
        { idempotencyKey: "ct-" + uid + "-" + code + "-" + Math.floor(Date.now() / 60000) },
      );
      return { url: session.url };
    });
  });
}
