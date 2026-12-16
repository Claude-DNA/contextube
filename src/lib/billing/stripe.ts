import Stripe from "stripe";
import { plans, packs, type Plan } from "./catalog";
import { record, BillingError, type Account } from "./store";
import type { DB } from "./store";

/** Reads a pasted setting, ignoring surrounding spaces, line breaks and quote marks. */
export function setting(name: string) {
  return (process.env[name] ?? "")
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .trim();
}
/** Names what kind of value was pasted, without revealing it. */
export function keyKind(key: string) {
  if (!key) return "missing";
  if (/^[A-Za-z_][A-Za-z0-9_]*\s*=/.test(key)) return "includes a variable name before the key (NAME=...)";
  if (key.startsWith("pk_")) return "is a publishable key (pk_), not the secret key";
  if (key.startsWith("whsec_")) return "is a webhook signing secret (whsec_), not the API key";
  if (/^[^\x21-\x7e]/.test(key)) return "starts with an unusual character";
  return "is not a Stripe secret key (" + key.length + " characters)";
}
/** Which payment checks fail, as plain labels (never values). Empty when checkout is on. */
export function blockers() {
  const key = setting("CT_STRIPE_KEY");
  const production = process.env.VERCEL_ENV === "production";
  const out: string[] = [];
  if (!setting("CT_WEBHOOK_SECRET")) out.push("CT_WEBHOOK_SECRET missing");
  if (/^(sk|rk)_live_/.test(key)) {
    if (!production) out.push("live key outside production");
    if (setting("CT_LIVE_PAYMENTS") !== "enabled") out.push("CT_LIVE_PAYMENTS not enabled");
  } else if (/^(sk|rk)_test_/.test(key)) {
    if (production) out.push("test key in production");
  } else out.push("CT_STRIPE_KEY " + keyKind(key));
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
