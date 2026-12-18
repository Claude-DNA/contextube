import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { navigatorFor, tokens } from "../src/lib/navigator";
import { adaptivePages, revision } from "../src/lib/adaptive";
import { guidance } from "../src/lib/evidence";
const body = Array.from({ length: 1200 }, (_, i) =>
  i === 620 ? "amber" : i % 12 === 0 ? "river" : "item" + i,
).join(" ");
const run = navigatorFor(body, []),
  v = revision("test", body, []);
test("rare terms and nearby words direct the first source selection", () => {
  const pages = adaptivePages(run, v, "amber river", 1024, "auto", "evidence");
  assert.match(pages[0].passages[0], /amber/);
  assert.equal(
    guidance(
      "amber river",
      pages[0].passages,
      pages[0].ids,
      pages[0].next,
      "detail",
    ),
    "review",
  );
  assert.ok(pages[0].next);
  assert.notEqual(
    pages[0].next,
    adaptivePages(run, v, "amber river", 1024)[0].next,
  );
});
test("separate matches, single keywords and editorial notes cannot trigger review", () => {
  assert.equal(
    guidance(
      "amber river",
      ["amber", "river"],
      ["P1", "P100"],
      "next",
      "detail",
    ),
    "expand",
  );
  assert.equal(
    guidance("river", ["river"], ["P1"], null, "detail"),
    "exhausted",
  );
  const p = adaptivePages(
    navigatorFor("", [{ layer: 2, text: "amber river" }]),
    "notes",
    "amber river",
    512,
    "auto",
    "evidence",
  )[0];
  assert.equal(
    guidance("amber river", p.passages, p.ids, p.next, p.intent),
    "exhausted",
  );
});
test("evidence pages respect budgets without duplicate word offsets", () => {
  for (const cap of [128, 256, 512, 1024, 2048, 4096]) {
    const seen = new Set<number>();
    let spent = 0;
    for (const p of adaptivePages(
      run,
      v,
      "river amber",
      cap,
      "detail",
      "evidence",
    )) {
      spent += tokens(p.payload);
      assert.equal(p.spent, spent);
      assert.ok(spent <= cap);
      p.passages.forEach((passage, index) => {
        const start = Number(p.ids[index].slice(1));
        passage.split(" ").forEach((word, i) => {
          assert.equal(word, run.words[start - 1 + i]);
          assert.ok(!seen.has(start + i));
          seen.add(start + i);
        });
      });
    }
  }
});
test("published review counts reconcile with trial records", () => {
  const { summary, rows } = JSON.parse(
    readFileSync("public/evidence-results.json", "utf8"),
  );
  const ui = JSON.parse(
    readFileSync("src/app/efficiency/evidence.json", "utf8"),
  );
  assert.deepEqual(summary, ui);
  for (const s of summary) {
    const group = rows.filter((r: { budget: number }) => r.budget === s.budget);
    assert.equal(group.length, 207);
    assert.equal(
      group.filter((r: { retained: boolean }) => r.retained).length,
      s.retained,
    );
    assert.equal(
      group.filter((r: { earlyReview: boolean }) => r.earlyReview).length,
      s.earlyReviews,
    );
    assert.equal(s.hits - s.retained, s.premature);
  }
});
