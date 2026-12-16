import Stripe from "stripe";
import { plans, packs, type Plan } from "./catalog";
import { record, BillingError, type Account } from "./store";
import type { DB } from "./store";

/** Reads a pasted setting, ignoring surrounding spaces, line breaks and quote marks. */
export function setting(name: string) {
  return (process.env[name] ?? "").trim().replace(/^["']+|["']+$/g, "").trim();
}
/** Which payment checks fail, as plain labels (never values). Empty when checkout is on. */
export function blockers() {
  const key = setting("CT_STRIPE_KEY");
  const production = process.env.VERCEL_ENV === "production";
  const out: string[] = [];
  if (!setting("CT_WEBHOOK_SECRET")) out.push("CT_WEBHOOK_SECRET missing");
  if (key.startsWith("sk_live_")) {
    if (!production) out.push("live key outside production");
    if (setting("CT_LIVE_PAYMENTS") !== "enabled") out.push("CT_LIVE_PAYMENTS not enabled");
  } else if (key.startsWith("sk_test_")) {
    if (production) out.push("test key in production");
  } else out.push(key ? "CT_STRIPE_KEY is not an sk_live_ or sk_test_ key" : "CT_STRIPE_KEY missing");
  return out;
}
export function enabled() {
  return blockers().length === 0;
}
export function stripe() {
  if (!enabled()) throw new BillingError("Payments are unavailable.");
  return new Stripe(setting("CT_STRIPE_KEY"), {
    timeout: 8000,
    maxNetworkRetries: 1,
  });
}
export function offer(code: string) {
  if (Object.hasOwn(packs, code))
    return {
      dollars: Number(code),
      credits: packs[Number(code) as keyof typeof packs],
      plan: null,
    };
  if (!Object.hasOwn(plans, code) || code === "free")
    throw new BillingError("Invalid offer.");
  const plan = code as Plan;
  return { dollars: plans[plan][0], credits: plans[plan][1], plan };
}
export function payment(
  ref: string,
  code: string,
  cents: number,
  customer: string,
  renewal?: { id: string; end: number },
) {
  const o = offer(code);
  return async (a: Account, db: DB) => {
    if (
      !customer ||
      a.customer !== customer ||
      cents !== 100 * o.dollars ||
      !!o.plan !== !!renewal
    )
      throw new BillingError("Payment mismatch.");
    if (renewal && o.plan) {
      const until = new Date(renewal.end * 1000);
      if (
        !Number.isFinite(until.getTime()) ||
        until <= new Date() ||
        (a.paid_until && a.paid_until >= until)
      )
        return;
      if (a.subscription && a.subscription !== renewal.id)
        throw new BillingError("Subscription mismatch.");
      if (
        !(await record(
          db,
          a.uid,
          ref,
          o.plan + " renewal",
          o.credits - a.included,
        ))
      )
        return;
      a.subscription = renewal.id;
      a.plan = o.plan;
      a.paid_until = until;
      a.included = o.credits;
      a.period = ref;
    } else if (await record(db, a.uid, ref, "Top-up", o.credits))
      a.extra += o.credits;
  };
}
