import { guidance } from "../src/lib/evidence";
import { readFileSync, writeFileSync } from "node:fs";
import { adaptivePages, revision } from "../src/lib/adaptive";
import { navigatorFor, tokens } from "../src/lib/navigator";
import { checkEvidence, reduction } from "../src/lib/efficiency";
const read = (file: string) => readFileSync(file, "utf8");
const questions = JSON.parse(read("bench/questions2.json"));
const rows = [];
for (const slug of Object.keys(questions)) {
  const { chunks } = JSON.parse(read("seed/" + slug + ".json"));
  const body = read("seed/sources/" + slug + ".txt").trim();
  const run = navigatorFor(body, chunks),
    version = revision(slug, body, chunks);
  for (const [i, { question, evidence }] of questions[slug].entries()) {
    if (!checkEvidence([body], evidence)) continue;
    for (const budget of [512, 1024, 2048]) {
      const pages = adaptivePages(
        run,
        version,
        question,
        budget,
        "auto",
        "evidence",
      );
      const review = pages.findIndex(
        (p) =>
          guidance(question, p.passages, p.ids, p.next, p.intent) === "review",
      );
      const taken = review < 0 ? pages : pages.slice(0, review + 1);
      const retained = taken.some((p) => checkEvidence(p.fields, evidence));
      const hit = pages.findIndex((p) => checkEvidence(p.fields, evidence));

      const cost = (p: typeof pages) =>
        p.reduce(
          (sum, x) =>
            sum +
            x.input +
            tokens(question.trim()) +
            (x.cursor === "start" ? 0 : tokens(x.cursor)),
          0,
        );
      const full = tokens(question.trim()) + run.originalCost;
      rows.push({
        slug,
        id: i + 1,
        budget,
        full,
        first: pages[0].input,
        steps: pages.length,
        requests: taken.length,
        hit: hit >= 0,
        retained,
        earlyReview: taken.length < pages.length,
        early: cost(taken),
        all: cost(pages),
        retry: cost(taken) + (retained ? 0 : full),
      });
    }
  }
}
const summary = [512, 1024, 2048].map((budget) => {
  const group = rows.filter((x) => x.budget === budget);
  const sum = (k: "early" | "all" | "retry" | "full" | "requests") =>
    group.reduce((n, x) => n + x[k], 0);
  return {
    budget,
    eligible: group.length,
    retained: group.filter((x) => x.retained).length,
    earlyReviews: group.filter((x) => x.earlyReview).length,
    premature: group.filter((x) => x.hit && !x.retained).length,
    unsupported: group.filter((x) => x.earlyReview && !x.retained).length,
    hits: group.filter((x) => x.hit).length,
    requests: sum("requests"),
    early: sum("early"),
    all: sum("all"),
    retry: sum("retry"),
    netReduction: reduction(sum("full"), sum("retry")),
  };
});
console.log(summary);
writeFileSync(
  "public/evidence-results.json",
  JSON.stringify({ summary, rows }) + "\n",
);
writeFileSync(
  "src/app/efficiency/evidence.json",
  JSON.stringify(summary, null, 2) + "\n",
);
