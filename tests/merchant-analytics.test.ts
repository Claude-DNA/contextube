import { test } from "node:test";
import assert from "node:assert/strict";
import {
  analyze,
  sampleReport,
  summarize,
} from "../src/lib/merchant-analytics";
import { draft, buildPackage } from "../src/lib/entry-package";
import { extract } from "../src/lib/entry-scan";
import { emptyCommerce } from "../src/lib/commerce";
import report from "./fixtures/merchant-analytics.json";

test("WordPress Playground export counts reads per field independently of ratings", () => {
  const data = analyze(report);
  const s = summarize(data.checks);
  assert.equal(s.products, 1);
  assert.equal(s.affected, 1);
  assert.equal(s.reads, 9);
  assert.equal(s.missing, 7);
  assert.deepEqual(
    s.gaps.map((g) => g.field),
    ["returns", "warranty", "avoid_if", "solves", "suits"],
  );
  assert.deepEqual(data.ratings?.accuracy, { count: 0, sum: 0 });
  assert.equal(data.ratings?.relevance.sum, 5);
});
test("dashboard ranks by missing count and keeps full denominators", () => {
  const s = summarize(sampleReport.checks);
  assert.equal(s.products, 4);
  assert.equal(s.affected, 3);
  assert.equal(s.gaps[0].field, "delivery");
  assert.equal(s.gaps[0].missing, 43);
  assert.equal(s.gaps.find((x) => x.field === "warranty")?.reads, 59);
  assert.equal(s.gaps.find((x) => x.field === "warranty")?.items.length, 1);
});
test("reject invalid dates, duplicate rows, impossible ratings and inconsistent counters", () => {
  const r = report.fields[0];
  for (const patch of [
    { from: "2026-02-30" },
    { fields: [r, r] },
    { fields: [{ ...r, reads: 0 }] },
    { fields: [{ ...r, missing: 3 }] },
    { ratings: { ...report.ratings, accuracy: { sum: 6, count: 1 } } },
    { ratings: { ...report.ratings, reports: 0 } },
    { fields: [{ ...r, field: "other" }] },
  ])
    assert.throws(() => analyze({ ...report, ...patch }));
  assert.deepEqual(
    analyze({ ...report, fields: [], ratings: null }).checks,
    [],
  );
});
test("Easy Entry audits distinguish unknown stock from unavailable items and respect zero prices", async () => {
  const rows = ["Blue", "Red", "Green"].map((name, i) => {
    const row = draft(
      extract(
        "<html><head><title>Notebook</title></head><body><main><p>A ruled notebook with a hard cover for keeping track of daily ideas.</p></main></body></html>",
        new URL("https://shop.example/" + i),
      )!,
    );
    row.commerce = {
      ...emptyCommerce({
        name,
        brand: "Line",
        sku: name,
        availability: i === 0 ? undefined : "out_of_stock",
        price: 0,
        currency: "CAD",
        checked_at:
          ["2026-11-01", "2026-12-20", "2026-12-21"][i] + "T00:00:00Z",
      }),
      suits: ["writers"],
      solves: ["notes"],
      avoid_if: ["watercolors"],
    };
    return row;
  });
  const data = analyze(
    await buildPackage(rows, "Shop", true),
    Date.parse("2026-12-20T01:00:00Z"),
  );
  assert.equal(data.live, false);
  assert.equal(data.ratings, null);
  const summary = summarize(data.checks);
  assert.equal(summary.affected, 2);
  assert.deepEqual(
    summary.gaps.map((g) => g.field),
    ["availability", "future", "stale"],
  );
  assert.throws(() => analyze({ items: [] }));
});
