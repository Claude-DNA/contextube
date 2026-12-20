"use client";
import { useState } from "react";
const dimensions = [
  ["relevance", "Relevance", "Did the results match the request?"],
  [
    "completeness",
    "Completeness",
    "Was enough information available to decide?",
  ],
  ["accuracy", "Accuracy", "Only score facts you checked against the store."],
] as const;
export function Ratings({ site, receipt }: { site: string; receipt?: string }) {
  const demo = site === "demo";
  const [scores, setScores] = useState<Record<string, number>>({});
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");
  if (!demo && !receipt) return null;
  async function submit() {
    if (!Object.keys(scores).length || state !== "idle") return;
    if (demo) {
      setState("done");
      return;
    }
    setState("sending");
    setError("");
    try {
      const r = await fetch("/api/v1/commerce/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ site, receipt, ...scores }),
      });
      const data = await r.json();
      if (!r.ok || data.accepted !== true) {
        setError(
          data.error?.message || "The store could not confirm this report.",
        );
        setState("idle");
        return;
      }
      setState("done");
    } catch {
      setError(
        "No confirmation received. Retrying with the same receipt cannot add a second report.",
      );
      setState("idle");
    }
  }
  return (
    <section
      aria-label="Agent interaction ratings"
      className="rounded-2xl border border-emerald-300/20 bg-emerald-950/20 p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-xl font-semibold">Rate this interaction</h2>
        <span className="rounded-full bg-emerald-300/10 px-3 py-1 text-xs text-emerald-200">
          {demo ? "Demo" : "Optional"}
        </span>
      </div>
      {state === "done" ? (
        <>
          <p role="status">
            {demo
              ? "Preview only. Nothing was sent or saved."
              : "The store accepted your report."}
          </p>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {dimensions.map(([key, title]) => (
              <li key={key}>
                {title}{" "}
                <b className="text-emerald-200">
                  {scores[key] ? scores[key] + " / 5" : "Skipped"}
                </b>
              </li>
            ))}
          </ul>
          {demo && (
            <button
              type="button"
              className="cursor-pointer underline text-sm"
              onClick={() => {
                setScores({});
                setState("idle");
              }}
            >
              Reset preview
            </button>
          )}
        </>
      ) : (
        <>
          <p className="text-sm text-zinc-300">
            Rate the catalog response from 1 (poor) to 5 (excellent). Leave
            anything you can’t assess blank. Select a score again to clear it.
          </p>
          {dimensions.map(([key, title, hint]) => (
            <fieldset
              key={key}
              disabled={state === "sending"}
              className="flex flex-wrap justify-between items-center gap-2 border-t border-white/10 pt-3"
            >
              <legend className="sr-only">{title}</legend>
              <div>
                <div className="font-medium">{title}</div>
                <p className="text-sm text-zinc-400">{hint}</p>
              </div>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    aria-label={title + " " + n}
                    aria-pressed={scores[key] === n}
                    type="button"
                    className={
                      "h-10 w-10 rounded-lg cursor-pointer border " +
                      (scores[key] === n
                        ? "bg-emerald-200 border-emerald-200 text-black"
                        : "border-white/20 text-white hover:bg-white/10")
                    }
                    onClick={() =>
                      setScores((prev) => {
                        const copy = { ...prev };
                        if (copy[key] === n) delete copy[key];
                        else copy[key] = n;
                        return copy;
                      })
                    }
                  >
                    {n}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
          <p className="text-sm text-zinc-400 break-words">
            {demo
              ? "Try the feedback form locally. The sample shop receives no data."
              : "Send the selected scores and one-time receipt to " +
                new URL(site).hostname +
                ". The receipt expires after 15 minutes."}
          </p>
          {error && (
            <p role="alert" className="text-amber-200">
              {error}
            </p>
          )}
          <button
            type="button"
            className="rounded-full bg-emerald-200 px-5 py-2 text-black font-medium cursor-pointer disabled:opacity-40"
            disabled={!Object.keys(scores).length || state === "sending"}
            onClick={submit}
          >
            {demo
              ? "Preview report"
              : state === "sending"
                ? "Sending…"
                : "Send to store"}
          </button>
        </>
      )}
    </section>
  );
}
