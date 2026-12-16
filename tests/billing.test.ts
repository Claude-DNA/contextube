// Billing against a real Postgres. Run: DATABASE_URL=postgres://… npx tsx --test tests/billing.test.ts
// (apply db/schema.sql first with npm run migrate). Skips without DATABASE_URL.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const db = process.env.DATABASE_URL;
const opts = { skip: !db && "DATABASE_URL is not set" };

process.env.PUBLISH_KEYS = "andrei:aaaaaaaaaaaaaaaaaaaa,studio:studio-publish-secret-0123456789";
process.env.CT_STRIPE_KEY = "sk_test_mock";
process.env.CT_WEBHOOK_SECRET = "whsec_mock";
delete process.env.VERCEL_ENV;

import { billingKey, signature, studioReturn } from "../src/lib/billing/auth";
import { locked, reserve, settle } from "../src/lib/billing/store";
import { payment, offer, stripe, enabled, blockers } from "../src/lib/billing/stripe";
import { pool } from "../src/lib/db";
import * as account from "../src/app/api/billing/account/route";
import * as reserveRoute from "../src/app/api/billing/reserve/route";
import * as settleRoute from "../src/app/api/billing/settle/route";
import * as checkout from "../src/app/api/billing/checkout/route";
import * as webhook from "../src/app/api/billing/webhook/route";

after(async () => {
  if (db) await pool().end();
});

const id = () => "u-" + randomUUID();
function tx<T>(uid: string, fn: Parameters<typeof locked<T>>[2]) {
  return pool()
    .connect()
    .then(async (c) => {
      try {
        await c.query("BEGIN");
        const out = await locked(c, uid, fn);
        await c.query("COMMIT");
        return out;
      } catch (e) {
        await c.query("ROLLBACK");
        throw e;
      } finally {
        c.release();
      }
    });
}
const read = (uid: string) => tx(uid, async (a) => [a.included, a.extra]);

function signed(path: string, body: object, opts: { time?: number; key?: Buffer } = {}) {
  const text = JSON.stringify(body);
  const time = String(opts.time ?? Date.now());
  return new Request("https://contextube.ai/api/billing/" + path, {
    method: "POST",
    body: text,
    headers: {
      "content-type": "application/json",
      "x-ct-time": time,
      "x-ct-signature": signature(opts.key ?? billingKey()!, time, text),
    },
  });
}

test("derives the billing key from the Studio publish secret, not the other writers", () => {
  const k = billingKey()!;
  assert.equal(k.length, 32);
  process.env.PUBLISH_KEYS = "andrei:aaaaaaaaaaaaaaaaaaaa";
  assert.equal(billingKey(), null);
  process.env.PUBLISH_KEYS = "andrei:aaaaaaaaaaaaaaaaaaaa,studio:studio-publish-secret-0123456789";
  assert.deepEqual(billingKey(), k);
});

test("accepts only Studio return addresses", () => {
  assert.equal(studioReturn("https://contextcloud.studio/wallet?x=1"), "https://contextcloud.studio/wallet");
  assert.equal(studioReturn("https://ru.contextcloud.studio/wallet"), "https://ru.contextcloud.studio/wallet");
  for (const bad of ["https://evil.example/wallet", "http://contextcloud.studio/wallet", "https://contextcloud.studio.evil.example/", 5])
    assert.throws(() => studioReturn(bad));
});

test("ledger: welcome once, holds, overspend, settle", opts, async () => {
  const u = id();
  assert.deepEqual(await read(u), [500, 1000]);
  assert.deepEqual(await read(u), [500, 1000]);
  await tx(u, reserve("entry", 650, "r-" + u));
  assert.deepEqual(await read(u), [0, 850]);
  await assert.rejects(tx(u, reserve("chat", 900, "t-" + u)), /Insufficient/);
  await assert.rejects(tx(id(), settle("r-" + u, 10)));
  await tx(u, settle("r-" + u, 20));
  assert.deepEqual(await read(u), [480, 1000]);
  await assert.rejects(tx(u, settle("r-" + u, 20)));
  await tx(u, reserve("chat", 700, "x-" + u));
  await tx(u, settle("x-" + u, 0));
  assert.deepEqual(await read(u), [480, 1000]);
});

test("payments check cents and customer, and apply once", opts, async () => {
  const u = id();
  await tx(u, async (a) => {
    a.customer = "cus-" + u;
  });
  await assert.rejects(tx(u, payment("p-" + u, "25", 1, "cus-" + u)));
  await assert.rejects(tx(u, payment("p-" + u, "25", 2500, "wrong")));
  for (let i = 0; i < 2; i++) await tx(u, payment("p-" + u, "25", 2500, "cus-" + u));
  assert.deepEqual(await read(u), [500, 27250]);
  const sub = { id: "sub-" + u, end: Math.floor(Date.now() / 1000) + 86400 };
  await tx(u, payment("inv-" + u, "creator", 900, "cus-" + u, sub));
  await tx(u, payment("inv-" + u, "creator", 900, "cus-" + u, sub));
  assert.deepEqual(await read(u), [6000, 27250]);
  assert.throws(() => offer("unknown"));
});

test("signed Studio requests: account, reserve, settle", opts, async () => {
  const u = id();
  const unsigned = new Request("https://contextube.ai/api/billing/account", {
    method: "POST",
    body: JSON.stringify({ uid: u, verified: true }),
  });
  assert.equal((await account.POST(unsigned)).status, 401);
  assert.equal((await account.POST(signed("account", { uid: u, verified: true }, { time: Date.now() - 600_000 }))).status, 401);
  assert.equal((await account.POST(signed("account", { uid: u, verified: true }, { key: Buffer.alloc(32) }))).status, 401);
  assert.equal((await account.POST(signed("account", { uid: u, verified: false }))).status, 402);

  const first = await (await account.POST(signed("account", { uid: u, verified: true }))).json();
  assert.equal(first.included + first.extra, 1500);
  assert.equal(first.checkout, true);

  const ref = randomUUID();
  assert.equal((await reserveRoute.POST(signed("reserve", { uid: u, verified: true, service: "chat", limit: 5000, ref }))).status, 402);
  assert.equal((await reserveRoute.POST(signed("reserve", { uid: u, verified: true, service: "chat", limit: 300, ref }))).status, 200);
  assert.equal((await reserveRoute.POST(signed("reserve", { uid: u, verified: true, service: "chat", limit: 300, ref }))).status, 402);
  const held = await (await account.POST(signed("account", { uid: u, verified: true }))).json();
  assert.equal(held.held, 300);
  assert.equal((await settleRoute.POST(signed("settle", { uid: u, ref, cost: 42 }))).status, 200);
  const done = await (await account.POST(signed("account", { uid: u, verified: true }))).json();
  assert.equal(done.included + done.extra, 1458);
  assert.equal(done.held, 0);
  assert.equal(done.history[0].label, "chat");
  assert.equal(done.history[0].amount, -42);
});

test("checkout refuses non-Studio return addresses before contacting Stripe", opts, async () => {
  const r = await checkout.POST(signed("checkout", { uid: id(), verified: true, code: "10", returnUrl: "https://evil.example/" }));
  assert.equal(r.status, 402);
});

test("webhook: verified events credit once, tampered ones are refused", opts, async () => {
  assert.equal(enabled(), true);
  const u = id();
  await tx(u, async (a) => {
    a.customer = "cus-" + u;
  });
  const event = {
    id: "evt-" + u,
    object: "event",
    livemode: false,
    type: "payment_intent.succeeded",
    data: {
      object: {
        id: "pi-" + u,
        object: "payment_intent",
        currency: "usd",
        customer: "cus-" + u,
        amount_received: 1000,
        metadata: { app: "context-wallet", uid: u, code: "10" },
      },
    },
  };
  const payload = JSON.stringify(event);
  const header = stripe().webhooks.generateTestHeaderString({ payload, secret: "whsec_mock" });
  const send = (body: string) =>
    webhook.POST(new Request("https://contextube.ai/api/billing/webhook", { method: "POST", body, headers: { "stripe-signature": header } }));
  assert.equal((await send(payload + " ")).status, 400);
  assert.equal((await send(payload)).status, 200);
  assert.equal((await send(payload)).status, 200);
  assert.deepEqual(await read(u), [500, 11000]);
});

test("payments stay off for live keys outside production and for test keys in production", () => {
  process.env.CT_STRIPE_KEY = "sk_live_mock";
  assert.equal(enabled(), false);
  process.env.VERCEL_ENV = "production";
  assert.equal(enabled(), false);
  process.env.CT_LIVE_PAYMENTS = "enabled";
  assert.equal(enabled(), true);
  process.env.CT_STRIPE_KEY = "sk_test_mock";
  assert.equal(enabled(), false);
  delete process.env.VERCEL_ENV;
  delete process.env.CT_LIVE_PAYMENTS;
});

test("pasted settings with spaces, line breaks or quotes still work, and failures are named", () => {
  process.env.CT_STRIPE_KEY = ' "sk_live_mock"\n';
  process.env.CT_WEBHOOK_SECRET = " whsec_mock\n";
  process.env.CT_LIVE_PAYMENTS = "enabled ";
  process.env.VERCEL_ENV = "production";
  assert.equal(enabled(), true);
  process.env.CT_STRIPE_KEY = "\uFEFFsk_live_mock";
  assert.equal(enabled(), true);
  process.env.CT_STRIPE_KEY = "rk_live_mock";
  assert.equal(enabled(), true);
  process.env.CT_STRIPE_KEY = "CT_STRIPE_KEY=sk_live_mock";
  assert.deepEqual(blockers(), ["CT_STRIPE_KEY includes a variable name before the key (NAME=...)"]);
  process.env.CT_STRIPE_KEY = "pk_live_mock";
  assert.match(blockers()[0], /publishable/);
  process.env.CT_STRIPE_KEY = "sk_test_mock";
  process.env.CT_WEBHOOK_SECRET = "whsec_mock";
  delete process.env.VERCEL_ENV;
  delete process.env.CT_LIVE_PAYMENTS;
});
