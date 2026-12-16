import { createHmac, timingSafeEqual } from "node:crypto";
import { BillingError } from "./store";

/**
 * Key for signed Studio → ConteXtube billing requests.
 * CT_BILLING_SECRET (32+ characters) wins; otherwise it is derived from the existing
 * `studio:<secret>` entry in PUBLISH_KEYS, which Studio holds as CONTEXTUBE_PUBLISH_KEY.
 * Deriving keeps billing signatures separate from publish tokens without a second secret.
 */
export function billingKey(): Buffer | null {
  const explicit = process.env.CT_BILLING_SECRET?.trim();
  if (explicit && explicit.length >= 32) return Buffer.from(explicit);
  for (const pair of (process.env.PUBLISH_KEYS ?? "").split(",")) {
    const i = pair.indexOf(":");
    if (i < 1 || pair.slice(0, i).trim() !== "studio") continue;
    const secret = pair.slice(i + 1).trim();
    if (secret.length >= 16 && secret !== "replace-me")
      return createHmac("sha256", secret).update("context-billing-v1").digest();
  }
  return null;
}

export function signature(key: Buffer, time: string, body: string) {
  return createHmac("sha256", key).update(time + "." + body).digest("hex");
}

export class Unauthorized extends Error {}

/** Reads a Studio request signed with `x-ct-time` and `x-ct-signature`; refuses anything else or older than five minutes. */
export async function studioRequest(req: Request): Promise<Record<string, unknown>> {
  const key = billingKey();
  if (!key) throw new Unauthorized("Billing is not configured.");
  const time = req.headers.get("x-ct-time") ?? "";
  const given = Buffer.from(req.headers.get("x-ct-signature") ?? "", "hex");
  const body = await req.text();
  const age = Math.abs(Date.now() - Number(time));
  const expected = Buffer.from(signature(key, time, body), "hex");
  if (!/^\d{13}$/.test(time) || !(age <= 300_000) || given.length !== expected.length || !timingSafeEqual(given, expected))
    throw new Unauthorized("Bad signature.");
  const data = JSON.parse(body);
  if (!data || typeof data !== "object" || typeof data.uid !== "string" || !/^[\w-]{1,100}$/.test(data.uid))
    throw new BillingError("Invalid account.");
  return data;
}

/** Shapes every billing reply the same way: actionable refusals as 402, bad signatures as 401, the rest as 503. */
export async function billingRoute(req: Request, run: (data: Record<string, unknown>) => Promise<unknown>) {
  try {
    const data = await studioRequest(req);
    return Response.json(await run(data), { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    if (e instanceof Unauthorized) return Response.json({ error: e.message }, { status: 401 });
    if (e instanceof BillingError) return Response.json({ error: e.message }, { status: 402 });
    console.error("billing", e);
    return Response.json({ error: "Request failed. Check your settings and try again." }, { status: 503 });
  }
}

/** Only Studio pages may be Stripe return addresses (English and Russian sites, plus a configured Studio URL). */
export function studioReturn(url: unknown) {
  if (typeof url !== "string" || url.length > 500) throw new BillingError("Invalid return address.");
  const u = new URL(url);
  const configured = process.env.NEXT_PUBLIC_STUDIO_URL ? new URL(process.env.NEXT_PUBLIC_STUDIO_URL).origin : null;
  const ok =
    u.origin === configured ||
    (u.protocol === "https:" && (u.hostname === "contextcloud.studio" || u.hostname.endsWith(".contextcloud.studio")));
  if (!ok || u.username || u.password) throw new BillingError("Invalid return address.");
  return u.origin + u.pathname;
}
