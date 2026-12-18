// Run from the repository root with npx tsx bench/efficiency.ts
import { readFileSync, writeFileSync } from "node:fs";
import { prepare, reduction } from "../src/lib/efficiency";
const read = (p: string) => readFileSync(p, "utf8");
const questions = JSON.parse(read("bench/questions2.json"));
type Result = {
  slug: string;
  id: number;
  type: string;
  budget: number;
  eligible: boolean;
  full: number;
  search: number;
  layered: number;
  navigator: number;
  navigatorHit: boolean;
  navigatorEmpty: boolean;
  selected: string[];
  intent: string;
  searchHit: boolean;
  layeredHit: boolean;
  empty: boolean;
  layers: string[];
};
const rows: Result[] = [];
for (const slug of Object.keys(questions)) {
  const work = JSON.parse(read("seed/" + slug + ".json"));
  const run = prepare({ ...work, body: read("seed/sources/" + slug + ".txt") });
  for (const [i, q] of questions[slug].entries()) {
    for (const budget of [512, 1024, 2048]) {
      const r = run(q.question, budget, [q.evidence]);
      rows.push({
        slug,
        id: i + 1,
        type: q.type,
        budget,
        eligible: r.valid,
        full: r.full.total,
        search: r.search.total,
        layered: r.layered.total,
        navigator: r.navigator.total,
        navigatorHit: r.navigator.checks[0],
        navigatorEmpty: r.navigator.empty,
        selected: r.navigator.ids,
        intent: r.navigator.intent,
        searchHit: r.search.checks[0],
        layeredHit: r.layered.checks[0],
        empty: r.layered.empty,
        layers: r.layered.ids,
      });
    }
  }
}
function summarize(group: Result[]) {
  const eligible = group.filter((x) => x.eligible);
  const sum = (key: "full" | "search" | "layered" | "navigator") =>
    eligible.reduce((n, r) => n + r[key], 0);
  const method = (key: "search" | "layered" | "navigator") => {
    const misses = eligible.filter(
      (x) =>
        !x[
          key === "search"
            ? "searchHit"
            : key === "layered"
              ? "layeredHit"
              : "navigatorHit"
        ],
    );
    const retry = sum(key) + misses.reduce((s, x) => s + x.full, 0);
    return {
      tokens: sum(key),
      hits: eligible.length - misses.length,
      retry,
      netReduction: reduction(sum("full"), retry),
    };
  };
  return {
    questions: group.length,
    eligible: eligible.length,
    full: sum("full"),
    search: method("search"),
    layered: method("layered"),
    navigator: method("navigator"),
    navigatorEmpty: eligible.filter((x) => x.navigatorEmpty).length,
    empty: eligible.filter((x) => x.empty).length,
  };
}
const summary = [512, 1024, 2048].map((budget) => {
  const group = rows.filter((r) => r.budget === budget);
  return {
    budget,
    ...summarize(group),
    byWork: Object.fromEntries(
      Object.keys(questions).map((s) => [
        s,
        summarize(group.filter((r) => r.slug === s)),
      ]),
    ),
  };
});
writeFileSync(
  "public/efficiency-results.json",
  JSON.stringify({ encoding: "o200k_base", summary, rows }, null, 1) + "\n",
);
writeFileSync(
  "src/app/efficiency/summary.json",
  JSON.stringify(
    summary.map(({ byWork, ...metrics }) => metrics),
    null,
    2,
  ) + "\n",
);
console.log(summary.map(({ byWork, ...metrics }) => metrics));
