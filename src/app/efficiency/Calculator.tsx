"use client";
import { useState } from "react";
import type { Sample, Comparison } from "@/lib/efficiency";

const field =
  "mt-2 block w-full min-w-0 rounded-lg border border-gray-700 bg-black/50 px-3 py-2.5 text-base text-white";
const fmt = (n: number) => n.toLocaleString("en-US");
function resultLabel(n: number) {
  return n === 0
    ? "Same token count"
    : Math.abs(n) + "% " + (n > 0 ? "fewer tokens" : "more tokens");
}
function Report({ r }: { r: Comparison }) {
  const methods = [
    ["Full source", r.full, "bg-slate-400"],
    ["Passages only", r.search, "bg-sky-400"],
    ["Layers + passages", r.layered, "bg-amber-300"],
    ["Navigator", r.navigator, "bg-emerald-400"],
  ] as const;
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(r, null, 2)], { type: "application/json" }),
    );
    a.download = "contextube-comparison.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  return (
    <section className="mt-6 border-t border-gray-700 pt-5 space-y-4">
      <h3 className="text-xl font-semibold">Input tokens per question</h3>
      {methods.map(([name, m, color]) => (
        <div key={name}>
          <div className="mb-1 flex justify-between gap-2 text-sm">
            <span>{name}</span>
            <strong className="tabular-nums">
              {m.empty ? "No matching context" : fmt(m.total)}
            </strong>
          </div>
          <div className="rounded-full h-2.5 bg-gray-800 overflow-hidden">
            <div
              style={{
                width: (m.empty ? 0 : (100 * m.total) / r.full.total) + "%",
              }}
              className={color + " h-full rounded-full"}
            />
          </div>
        </div>
      ))}
      <div
        className="rounded-lg bg-black/50 p-4 text-sm space-y-2"
        role="status"
      >
        <p className="text-lg font-semibold">
          Layers + passages · {r.reduction === null
            ? "Try a larger budget or different terms"
            : resultLabel(r.reduction) + " on the first pass"}
        </p>
        <p>
          Each total includes the {r.full.request}-token question. The layered
          payload includes {r.layered.overhead} navigation tokens.
        </p>
        {r.layered.ids[0] === "full" ? (
          <p>
            The full source fits the budget, so both baseline methods use it directly.
          </p>
        ) : null}
        {!r.probes.length ? (
          <p className="text-amber-200">
            Evidence unchecked. Add a phrase from the source to test what
            survives.
          </p>
        ) : !r.valid ? (
          <p className="text-amber-200">
            A required phrase is missing from the original. Check your wording
            before interpreting savings.
          </p>
        ) : (
          <>
            <p className={r.retained ? "text-emerald-300" : "text-amber-200"}>
              Layers + passages · {r.retained
                ? "All required phrases retained."
                : "Missing evidence. A full reread may be needed."}
            </p>
            <p>
              With a full retry on a miss, layers use{" "}
              <b>{fmt(r.retryTotal!)}</b> tokens. Passages alone use{" "}
              <b>
                {fmt(
                  r.search.total +
                    (r.search.checks.every(Boolean) ? 0 : r.full.total),
                )}
              </b>
              . Navigator ({r.navigator.intent}) uses{" "}
              <b>{fmt(r.navigator.total + (r.navigator.checks.every(Boolean) ? 0 : r.full.total))}</b> tokens.
            </p>
          </>
        )}
      </div>
      {r.probes.map((p, i) => (
        <div
          key={i}
          className="break-words border-b border-gray-800 pb-2 text-sm"
        >
          <p>“{p}”</p>
          <p className="text-gray-400">
            {methods
              .map(([label, m]) => label + " " + (m.checks[i] ? "✓" : "✗"))
              .join(" · ")}
          </p>
        </div>
      ))}
      {methods.slice(1).map(([label, m]) => (
        <details key={label} className="text-sm">
          <summary className="cursor-pointer text-sky-300">
            Inspect {label.toLowerCase()} · {m.ids.length} selections
          </summary>
          <pre className="mt-2 max-h-72 whitespace-pre-wrap break-words overflow-auto rounded-lg bg-black p-3 text-xs">
            {m.payload || "No matching passages fit."}
          </pre>
        </details>
      ))}
      <button
        type="button"
        onClick={download}
        className="text-sm font-medium underline underline-offset-4"
      >
        Download comparison JSON including source text
      </button>
    </section>
  );
}
export function Calculator({
  samples,
  demo = false,
}: {
  samples: Sample[];
  demo?: boolean;
}) {
  const [i, pick] = useState(0);
  const [question, setQuestion] = useState(
    demo ? "What did the narrator find when he opened the door?" : "",
  );
  const [evidence, setEvidence] = useState(
    demo ? "Darkness there and nothing more" : "",
  );
  const [budget, setBudget] = useState(512);
  const [result, setResult] = useState<{ key: string; value: Comparison }>();
  const [busy, lock] = useState(false);
  const [error, fail] = useState("");
  const index = Math.min(i, samples.length - 1);
  const sample = samples[index];
  if (!sample) return <p>Select a page to measure its context.</p>;
  const key = JSON.stringify([sample, question, evidence, budget]);
  async function calculate() {
    lock(true);
    fail("");
    setResult(undefined);
    try {
      const { prepare } = await import("@/lib/efficiency");
      const value = prepare(sample)(question, budget, evidence.split("\n"));
      setResult({ key, value });
    } catch (e) {
      fail(e instanceof Error ? e.message : "Unable to calculate.");
    } finally {
      lock(false);
    }
  }
  return (
    <div className="rounded-2xl border border-gray-800 bg-gray-900/50 p-4 sm:p-6">
      <fieldset
        className="grid min-w-0 gap-4 text-sm text-gray-200"
        disabled={busy}
      >
        {samples.length > 1 ? (
          <label>
            Selected page
            <select
              value={index}
              className={field}
              onChange={(e) => {
                pick(Number(e.target.value));
                setEvidence("");
                setQuestion("");
              }}
            >
              {samples.map((s, j) => (
                <option key={j} value={j}>
                  {s.title}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <h3 className="text-xl font-medium text-white">{sample.title}</h3>
        )}
        {sample.truncated && (
          <p className="text-amber-200">
            The scan stopped at 24,000 characters. All measurements apply only
            to this excerpt.
          </p>
        )}
        <details>
          <summary className="cursor-pointer text-sky-300">
            View original text and choose evidence
          </summary>
          <p className="mt-3 max-h-52 overflow-auto whitespace-pre-wrap break-words">
            {sample.body}
          </p>
        </details>
        <label>
          Question
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={500}
            placeholder="Ask about a specific detail in the text"
            className={field}
          />
        </label>
        <label>
          Required phrases · optional, one per line
          <textarea
            rows={2}
            maxLength={1000}
            value={evidence}
            onChange={(e) => setEvidence(e.target.value)}
            className={field}
            placeholder="Paste an exact phrase from the source"
          />
        </label>
        <div className="flex flex-wrap items-end gap-4">
          <label className="grow">
            Context budget
            <select
              className={field}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value))}
            >
              {[256, 512, 1024, 2048, 4096].map((n) => (
                <option key={n} value={n}>
                  {fmt(n)} tokens
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="rounded-full px-5 py-3 bg-amber-300 font-semibold text-black hover:bg-amber-200 disabled:opacity-60"
            onClick={calculate}
          >
            {busy ? "Measuring…" : "Compare tokens"}
          </button>
        </div>
        <p className="text-xs leading-relaxed text-gray-400">
          Local calculation · o200k_base · No model call. The budget covers
          retrieved text, labels and navigation. P marks a source passage and L
          a layer. Phrase checks measure text retention only.
        </p>
      </fieldset>
      {error && (
        <p role="alert" className="mt-3 text-red-300">
          {error}
        </p>
      )}
      {result?.key === key && <Report r={result.value} />}
    </div>
  );
}
