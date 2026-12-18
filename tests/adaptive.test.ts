import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adaptivePages, revision } from "../src/lib/adaptive";
import { navigatorFor, tokens } from "../src/lib/navigator";
import { reduction } from "../src/lib/efficiency";
const body = Array.from({ length: 2200 }, (_, i) =>
  i % 6 === 0 ? "garden" : "item" + i,
).join(" ");
const run = navigatorFor(body, []);
const version = revision("demo", body, []);
test("response cap includes continuation labels and no source word is returned twice", () => {
  for (const budget of [128, 255, 256, 257, 512, 1024, 2048, 4096]) {
    const pages = adaptivePages(run, version, "garden", budget);
    let sum = 0;
    const words = new Set<number>();
    for (const [i, page] of pages.entries()) {
      sum += tokens(page.payload);
      assert.equal(page.spent, sum);
      assert.ok(sum <= budget);
      assert.equal(page.next, pages[i + 1]?.cursor ?? null);
      if (page.next)
        assert.ok(page.payload.startsWith("Next: " + page.next + "\n"));
      else assert.ok(!page.payload.startsWith("Next:"));
      page.ids.forEach((id, index) => {
        const start = Number(id.slice(1));
        for (let j = 0; j < page.fields[index].split(" ").length; j++) {
          assert.ok(!words.has(start + j));
          words.add(start + j);
        }
      });
    }
    if (budget >= 1024) assert.ok(pages.length > 1);
  }
});
test("cursors identify a deterministic plan and expire on changes", () => {
  const plan = adaptivePages(run, version, "garden", 1024);
  assert.deepEqual(plan, adaptivePages(run, version, "garden", 1024));
  assert.ok(plan[0].next);
  for (const p of [
    adaptivePages(run, version, "garden", 2048),
    adaptivePages(run, version, "garden item", 1024),
    adaptivePages(run, version, "garden", 1024, "overview"),
    adaptivePages(run, revision("demo", body + " extra", []), "garden", 1024),
  ])
    assert.notEqual(plan[0].next, p[0].next);
});
test("short sources, no result, large notes and bounds", () => {
  assert.equal(
    adaptivePages(navigatorFor("garden", []), "v", "garden", 128)[0].payload,
    "garden",
  );
  assert.equal(adaptivePages(run, version, "ocean", 1024)[0].next, null);
  const notes = navigatorFor("", [{ layer: 2, text: "garden ".repeat(300) }]);
  const p = adaptivePages(notes, "v", "garden", 512);
  assert.equal(p.length, 1);
  assert.deepEqual(p[0].ids, ["L2.1"]);
  for (const n of [127, 4097, 512.5])
    assert.throws(() => adaptivePages(run, version, "garden", n));
});
test("adaptive results reconcile with the fixed baseline", () => {
  const report = JSON.parse(
    readFileSync("public/adaptive-results.json", "utf8"),
  );
  const fixed = JSON.parse(
    readFileSync("src/app/efficiency/summary.json", "utf8"),
  );
  for (const s of report.summary) {
    const group = report.rows.filter(
      (r: { budget: number }) => r.budget === s.budget,
    );
    const sum = (k: string) =>
      group.reduce(
        (n: number, r: Record<string, number>) => n + Number(r[k]),
        0,
      );
    const baseline = fixed.find(
      (f: { budget: number }) => f.budget === s.budget,
    );
    assert.equal(group.length, baseline.eligible);
    assert.equal(sum("full"), baseline.full);
    for (const k of ["retry", "requests", "early", "all"])
      assert.equal(sum(k), s[k]);
    assert.equal(sum("hit"), s.hits);
    assert.equal(reduction(baseline.full, s.retry), s.netReduction);
  }
});
