# Retrieval efficiency, version 2

Run from the repository root after npm ci with Node 24.

```sh
npx tsx bench/efficiency.ts
npx tsx --test tests/efficiency.test.ts
```

The runner uses the existing seven works from seed/sources, their editorial layers from seed and the 213 questions from bench/questions2.json. It writes the calculator table in src/app/efficiency/summary.json and a per-question audit trail in public/efficiency-results.json. IDs are one-based positions within each work. The evidence field is used only to score the final selections. No answer choice, model answer or reference phrase participates in ranking.

For each question, compare the full original with three independent, single-request simulations at budgets of 512, 1024 and 2048 context tokens. One ranks 95-word passages with a stride of 75. The second adds editorial chunks and a short layer guide. Both score unique matched question terms with inverse source-passage frequency and a length penalty. Both greedily fit complete blocks, avoiding unnecessary processing of short originals. P labels are one-based source windows. L labels indicate layer and one-based chunk position. The online calculator applies the same procedure to a single scan excerpt and its current draft layers. Store mode uses the existing static Entry profile. Separate commerce metadata, images and the WooCommerce live profile are outside this benchmark.

Navigator uses 72-word windows on a 48-word stride. Its P labels give the one-based start word. It scores normalized terms by inverse block frequency, adjacent pairs, inferred intent and block length. Layer 0 defines priorities. A short original is returned directly for detail requests. The separate discovery document is outside the per-request calculation. All three methods are evaluated on the same questions. This development set does not establish generalization to new sites.

Count the trimmed question and payload separately with gpt-tokenizer o200k_base, including labels and navigation. The budget covers the payload only. If an item has no matching passage it is not reported as a successful saving. For evidence comparisons, normalize Unicode, punctuation, whitespace and case and require the reference text to appear as a contiguous substring of a single field. Six references could not be found in their own originals and are excluded from aggregate counts for all methods.

The retry scenario assumes an external check that can recognize every missing phrase, with a fresh full-text request including the question on each miss. Reduction = 100 × (1 − total including retries / full baseline), weighted by token counts. This is a sensitivity test, not a production agent's ability to know when information is missing. No model was invoked. Conversation carryover, answer generation, tool transport, inference cost, cache effects and preparation costs are not measured. The English lexical heuristic can miss paraphrases and languages without whitespace. The existing answer-quality study in RESULTS.md is a different experiment.

## Adaptive reading

Run `npx tsx bench/adaptive.ts` after the fixed benchmark. The same eligible questions are evaluated with cumulative response targets of 256, 512, 1024 and 2048 tokens, stopping at the requested cap. The API also supports caps through 4096. A block that does not fit can move to a later stage. Empty stages are skipped. The planner trims overlapping source windows and counts continuation labels. It never uses the reference to select or rank text.

The simulated reader knows the reference phrase and stops on its first appearance in a single field. A phrase split between selections counts as a miss. We charge each request for its question, returned text and any incoming continuation value. The first request uses the default start marker for this experiment, excluded as transport metadata. The all-pages comparison reads every selection under the same cap. The retry column adds one independent full request per miss. Real agents can stop at the wrong point. Tool wrappers, chat history, latency, server computation and output generation are outside this comparison.

## Evidence-guided retrieval

Run `npx tsx bench/evidence.ts`. This uses the adaptive benchmark's questions, eligibility, budget and input accounting. The evidence strategy centers 72-word windows on matching terms, scoring distinct query terms by inverse word frequency and proximity to the center. It keeps up to 96 windows with centers at least 36 words apart and retains ranked editorial fallbacks. Overview and connection requests use the standard ranking.

The reader pauses at the first review signal. A detail or evidence query needs at least two distinct normalized content terms in the same source passage and all query terms must be present. Receiving the full original also triggers review. The reference phrase is withheld from retrieval and pausing. We then check whether it appeared by the pause and whether it appeared anywhere in the plan. An unsupported early review lacks that phrase. A premature review loses a phrase available later. A match alone cannot establish answer correctness. This development set is small and has been reused across experiments. The retry scenario still assumes a perfect external check after reading.
