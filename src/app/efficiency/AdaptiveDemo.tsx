"use client";
import { useState } from "react";
export function AdaptiveDemo() {
  const [pages, setPages] = useState<string[]>([]);
  const [hint, setHint] = useState("");
  const [spent, setSpent] = useState(0);
  const [cursor, setCursor] = useState<string | null>("start");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function read() {
    if (busy || !cursor) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(
        "/api/v1/navigate?" +
          new URLSearchParams({
            id: "the-raven",
            q: "Raven Nevermore",
            strategy: "evidence",
            budget: "1024",
            cursor,
          }),
      );
      if (!res.ok || !res.headers.has("X-Context-Spent")) throw Error();
      const text = await res.text();
      setPages((prev) => [...prev, text.replace(/^Next: \d\.[\w-]{16}\n/, "")]);
      const signal = res.headers.get("X-Context-Guidance");
      setHint(
        signal === "review"
          ? "Review this passage. Check who speaks and what they say."
          : signal === "expand"
            ? "More passages are available if you need evidence."
            : "No more passages fit. Check the selections before answering.",
      );
      setSpent(Number(res.headers.get("X-Context-Spent")));
      setCursor(res.headers.get("X-Context-Next"));
    } catch {
      setError("Could not load this page. Retry or restart the example.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      id="adaptive"
      className="scroll-mt-24 space-y-4 rounded-2xl border border-emerald-800 bg-emerald-950/20 p-5"
    >
      <h2 className="text-xl font-semibold">Try adaptive reading</h2>
      <p>
        Find where the raven says “Nevermore” in <i>The Raven</i>. Read one
        selection at a time and stop when you have enough evidence.
      </p>
      <div
        className="flex flex-wrap items-center justify-between gap-2 text-sm text-emerald-200"
        aria-live="polite"
      >
        <span>
          {pages.length} {pages.length === 1 ? "request" : "requests"}
        </span>
        <span>{spent} / 1,024 response tokens</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-gray-800">
        <div
          className="h-full bg-emerald-400"
          style={{ width: (spent / 1024) * 100 + "%" }}
        />
      </div>
      {pages.map((p, i) => (
        <details
          key={i}
          open={i === pages.length - 1}
          className="rounded-lg bg-black/30 p-3"
        >
          <summary className="cursor-pointer text-sm font-semibold">
            Selection {i + 1}
          </summary>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-300">
            {p}
          </p>
        </details>
      ))}
      {hint && (
        <p role="status" className="text-emerald-200 text-sm">
          {hint}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap items-center gap-4">
        {cursor ? (
          <button
            disabled={busy}
            className="cursor-pointer rounded-full bg-emerald-300 px-4 py-2 font-medium text-black disabled:opacity-50"
            onClick={read}
          >
            {busy
              ? "Reading…"
              : pages.length
                ? "Read more evidence"
                : "Read first selection"}
          </button>
        ) : (
          <span>End of selection</span>
        )}
        {pages.length > 0 && (
          <button
            disabled={busy}
            className="cursor-pointer text-sm underline"
            onClick={() => {
              setCursor("start");
              setPages([]);
              setSpent(0);
              setHint("");
              setError("");
            }}
          >
            Restart
          </button>
        )}
      </div>
    </section>
  );
}
