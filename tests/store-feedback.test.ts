import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bindReceipt,
  submitFeedback,
  feedbackInput,
} from "../src/lib/store-feedback";
import { selectCatalog, storeInput } from "../src/lib/commerce-navigator";
import { tokens } from "../src/lib/navigator";
import type { pinnedReader } from "../src/lib/entry-scan";
process.env.CONTEXTUBE_FEEDBACK_SECRET = "test-only-".repeat(5);
const site = "https://shop.example",
  now = Date.now(),
  raw = Math.floor(now / 1000) + "." + "a".repeat(24) + "." + "b".repeat(64);
const receipt = bindReceipt(site, raw, now)!;
const report = { site, receipt, completeness: 4 };
const page = {
  checked_at: new Date(now).toISOString(),
  next: null,
  items: [{ id: 2, stock: "S", name: "Notebook" }],
  receipt: raw,
};
const input = storeInput.parse({ site, profile: "woocommerce" });
test("opt-in receipt is included in the page budget only for participating stores", () => {
  const request = { ...input, ratings: true };
  const out = selectCatalog(request, page);
  assert.equal(JSON.parse(out.payload).receipt, receipt);
  assert.equal(out.count, tokens(out.payload));
  assert.ok(out.count <= request.budget);
  for (const p of [
    selectCatalog(input, page),
    selectCatalog(request, { ...page, receipt: null }),
    selectCatalog(request, { ...page, receipt: "invalid" }),
  ])
    assert.ok(!p.payload.includes("receipt"));
  const constrained = selectCatalog(
    { ...request, budget: 256 },
    {
      ...page,
      items: [
        {
          ...page.items[0],
          name: "blue ".repeat(59).trim(),
          sku: "a1".repeat(48),
        },
      ],
    },
  );
  assert.ok(constrained.count <= 256);
  assert.equal(JSON.parse(constrained.payload).items.length, 1);
  assert.equal(JSON.parse(constrained.payload).receipt, undefined);
});
test("unknown fields, missing scores and unverified score types are rejected", () => {
  assert.ok(feedbackInput.safeParse(report).success);
  for (const data of [
    { site, receipt },
    { ...report, q: "private" },
    { ...report, accuracy: null },
    ...["1", 1.5, 0, 6, true].map((x) => ({ ...report, relevance: x })),
  ])
    assert.ok(!feedbackInput.safeParse(data).success);
});
test("binding rejects cross-store, expired, future and altered receipts before connecting", async () => {
  let calls = 0;
  const reader: typeof pinnedReader = async () => {
    calls++;
    throw Error("unreachable");
  };
  for (const [r, time] of [
    [{ ...report, site: "https://other.example" }, now],
    [report, now + 901000],
    [report, now - 2000],
    [{ ...report, receipt: receipt.replace(".a", ".c") }, now],
  ] as const)
    assert.equal((await submitFeedback(r, reader, time)).status, 403);
  assert.equal(calls, 0);
});
test("relay sends only the merchant receipt and selected scores, preserves duplicate rejection", async () => {
  let calls = 0;
  const reader: typeof pinnedReader = async (host, _signal, format) => {
    assert.equal(host, "shop.example");
    assert.equal(format, "json");
    return async (url, robots, body) => {
      if (robots) return { status: 404, body: "" };
      assert.equal(url.href, site + "/wp-json/contextube/v1/feedback");
      assert.deepEqual(JSON.parse(body!), { receipt: raw, completeness: 4 });
      calls++;
      return calls === 1
        ? { status: 200, body: '{"accepted":true}' }
        : { status: 409, body: "duplicate" };
    };
  };
  assert.equal((await submitFeedback(report, reader, now)).accepted, true);
  assert.equal((await submitFeedback(report, reader, now)).status, 409);
  assert.equal(calls, 2);
});
test("blocked policy and unconfirmed merchant replies fail closed", async () => {
  const blocked = await submitFeedback(
    report,
    async () => async () => ({
      status: 200,
      body: "User-agent: *\nDisallow: /",
    }),
    now,
  );
  assert.equal(blocked.status, 403);
  for (const status of [200, 302, 403, 429, 503]) {
    const result = await submitFeedback(
      report,
      async () => async (_, robots) =>
        robots
          ? { status: 404, body: "" }
          : { status, body: '{"accepted":false}' },
      now,
    );
    assert.equal(result.accepted, false);
    assert.equal(result.status, [403, 429].includes(status) ? status : 502);
  }
});
