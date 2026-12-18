import { terms, tokens, type navigatorFor } from "./navigator";

type Run = ReturnType<typeof navigatorFor>;
type Ranking = ReturnType<Run["rank"]>;
export type Guidance = "review" | "expand" | "exhausted";

// Re-center windows on the words from the question. A common character name
// should contribute less than an unusual object mentioned in the same scene.
export function evidenceRank(run: Run, q: string, base: Ranking) {
  const query = [...new Set(terms(q))].slice(0, 48);
  if (
    !run.words.length ||
    !query.length ||
    base.intent === "overview" ||
    base.intent === "connections"
  )
    return base;
  const wanted = new Set(query),
    freq = new Map<string, number>();
  const hits: { at: number; word: string }[] = [];
  run.words.forEach((word, at) => {
    for (const t of terms(word))
      if (wanted.has(t)) {
        hits.push({ at, word: t });
        freq.set(t, (freq.get(t) ?? 0) + 1);
      }
  });
  if (!hits.length) return base;
  const weights = new Map(
    query.map((t) => [
      t,
      Math.log(1 + run.words.length / (1 + (freq.get(t) ?? 0))),
    ]),
  );
  const candidates = new Map<number, number>();
  let left = 0;
  for (const { at } of hits) {
    const start = Math.max(0, Math.min(at - 36, run.words.length - 72));
    if (candidates.has(start)) continue;
    while (hits[left].at < start) left++;
    const best = new Map<string, number>();
    for (let j = left; j < hits.length && hits[j].at < start + 72; j++) {
      const { at: pos, word } = hits[j];
      best.set(
        word,
        Math.max(best.get(word) ?? 0, 1 - Math.abs(pos - at) / 100),
      );
    }
    let score = 0;
    for (const [term, v] of best) score += v * weights.get(term)!;
    candidates.set(start, score);
  }
  const picks: Ranking["ranked"] = [];
  const centers = new Set<number>();
  for (const [start, score] of [...candidates].sort((a, b) => b[1] - a[1])) {
    if (centers.has(start)) continue;
    for (let i = start - 35; i <= start + 35; i++) centers.add(i);
    const id = "P" + (start + 1),
      text = run.words.slice(start, start + 72).join(" "),
      line = id + " " + text;
    picks.push({
      score,
      b: {
        id,
        layer: 5,
        fields: [text],
        line,
        cost: tokens(line),
        unique: new Set<string>(),
        pairs: new Set<string>(),
      },
    });
    if (picks.length >= 96) break;
  }
  return {
    ...base,
    ranked: [...picks, ...base.ranked.filter((x) => x.b.id.startsWith("L"))],
  };
}

// A lexical signal calls for human or agent verification, never an assertion
// that a passage answers the question. Preserve the continuation either way.
export function guidance(
  q: string,
  passages: string[],
  ids: string[],
  next: string | null,
  intent: string,
): Guidance {
  const query = [...new Set(terms(q))];
  if (ids[0] === "full") return "review";
  if (query.length >= 2 && (intent === "detail" || intent === "evidence")) {
    for (const line of passages) {
      const words = new Set(terms(line));
      if (query.every((t) => words.has(t))) return "review";
    }
  }
  return next ? "expand" : "exhausted";
}
