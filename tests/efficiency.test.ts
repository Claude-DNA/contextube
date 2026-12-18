import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  prepare,
  checkEvidence,
  guide,
  tokens,
  reduction,
} from "../src/lib/efficiency";
const body =
  "The new journal holds 96 leaves. " +
  "Blank pages and binding materials. ".repeat(500) +
  "The secret colour is indigo.";
const sample = {
  title: "Journal",
  body,
  chunks: [
    {
      layer: 2,
      text: "Journal paper",
      source_quote: "The new journal holds 96 leaves.",
    },
  ],
};
const measure = prepare(sample);
test("checks are held out of selection, include the quote and navigation costs", () => {
  const a = measure("journal", 256, ["96 leaves"]);
  const b = measure("journal", 256, ["indigo"]);
  assert.equal(a.layered.payload, b.layered.payload);
  assert.ok(a.layered.payload.includes(guide));
  assert.ok(a.retained);
  assert.equal(a.retryTotal, a.layered.total);
  assert.equal(b.retryTotal, b.layered.total + b.full.total);
  assert.equal(a.layered.total, tokens("journal") + tokens(a.layered.payload));
  assert.equal(measure("journal", 256, ["not present"]).retryTotal, null);
});
test("no false savings for empty results, invalid inputs or short originals", () => {
  const a = measure("unrelated", 256);
  assert.equal(a.reduction, null);
  assert.equal(a.retryTotal, null);
  assert.throws(() => measure("", 256));
  assert.throws(() => measure("test", 0));
  assert.throws(() => prepare({ ...sample, body: " " }));
  const short = prepare({ ...sample, body: "Short description." })(
    "short",
    256,
  );
  assert.equal(short.reduction, 0);
  assert.equal(short.layered.payload, "Short description.");
  assert.equal(reduction(100, 130), -30);
  assert.equal(reduction(0, 0), null);
});
test("budgets include identifiers and instructions even for special-token literals", () => {
  for (const budget of [64, 128, 256, 512, 1024, 2048]) {
    const r = measure("journal <|endoftext|>", budget);
    for (const m of [r.search, r.layered, r.navigator])
      assert.ok(tokens(m.payload) <= budget);
  }
  assert(checkEvidence(["One, TWO!"], "one two"));
  assert(!checkEvidence(["one", "two"], "one two"));
  assert(!checkEvidence(["one"], "---"));
});
test("public results and displayed totals reconcile", () => {
  const { summary, rows } = JSON.parse(
    readFileSync("public/efficiency-results.json", "utf8"),
  );
  const ui = JSON.parse(
    readFileSync("src/app/efficiency/summary.json", "utf8"),
  );
  for (const row of ui) {
    const group = rows.filter(
      (r: { eligible: boolean; budget: number }) =>
        r.eligible && r.budget === row.budget,
    );
    assert.equal(group.length, row.eligible);
    for (const k of ["search", "layered", "navigator"]) {
      const retry = group.reduce(
        (n: number, r: Record<string, number>) =>
          n + r[k] + (r[k + "Hit"] ? 0 : r.full),
        0,
      );
      assert.equal(row[k].retry, retry);
      assert.equal(row[k].netReduction, reduction(row.full, retry));
    }
  }
  assert.equal(summary.length, ui.length);
});
