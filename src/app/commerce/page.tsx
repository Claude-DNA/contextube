"use client";
import { useState, useEffect } from "react";
import { Ratings } from "./Ratings";
import Link from "next/link";

type Entry = {
  id: string | number;
  name: string;
  sku?: string;
  availability: string;
  checked_at: string;
  sponsored?: { sponsor: string };
  options?: Record<string, string>;
};
type Result = {
  source: string;
  receipt?: string;
  items: Entry[];
  next: number | null;
  count: number;
  url: string;
};
const field =
  "mt-2 w-full rounded-lg border border-white/15 bg-zinc-950 px-3 py-3 text-base text-white";
const initial = { site: "demo", profile: "store", q: "notebook" };
export default function Commerce() {
  const [draft, setDraft] = useState(initial);
  const [params, setParams] = useState(initial);
  const [mode, setMode] = useState("stock");
  const [after, setAfter] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setLoading(true);
    setError("");
    setResult(null);
    const url =
      "/api/v1/commerce?" +
      new URLSearchParams({
        ...params,
        mode,
        after: String(after),
        budget: "512",
        ...(params.profile === "woocommerce" ? { ratings: "true" } : {}),
      });
    fetch(url, { signal: c.signal })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok)
          throw Error(data.error?.message || "Could not read this catalog.");
        if (!c.signal.aborted)
          setResult({
            ...data,
            count: Number(r.headers.get("X-Context-Tokens")),
            url,
          });
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [params, mode, after, revision]);
  function switchMode(value: string) {
    if (value === mode) return;
    setResult(null);
    setAfter(0);
    setMode(value);
  }
  return (
    <div className="mx-auto max-w-4xl px-5 pb-20 pt-28">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 text-sm">
        <Link href="/entry" className="text-gray-400">
          ← Easy Entry
        </Link>
        <Link href="/commerce/analytics" className="text-emerald-300">Merchant Analytics ↗</Link>
        <Link href="/for-agents" className="text-emerald-300">
          Agent guide ↗
        </Link>
      </div>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">
        Commerce Navigator
      </h1>
      <p className="my-4 max-w-xl text-gray-300">
        Check which products an agent sees before it opens any descriptions.
        Start with the sample stationery shop or enter a connected store.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setResult(null);
          setMode("stock");
          setAfter(0);
          setParams({ ...draft, site: draft.site.trim() });
          setRevision((x) => x + 1);
        }}
        className="my-7 grid gap-4 rounded-2xl border border-white/10 bg-zinc-900/70 p-5 text-sm text-gray-300 sm:grid-cols-2"
      >
        <label>
          Store origin
          <input
            className={field}
            required
            value={draft.site}
            onChange={(e) => setDraft({ ...draft, site: e.target.value })}
            placeholder="https://shop.example"
          />
        </label>
        <label>
          Catalog source
          <select
            className={field}
            value={draft.profile}
            onChange={(e) => setDraft({ ...draft, profile: e.target.value })}
          >
            <option value="store">Easy Entry snapshot</option>
            <option value="woocommerce">WooCommerce plugin</option>
          </select>
        </label>
        <label>
          Product or SKU
          <input
            className={field}
            value={draft.q}
            onChange={(e) => setDraft({ ...draft, q: e.target.value })}
            placeholder="All products"
            maxLength={120}
          />
        </label>
        <button
          disabled={loading}
          className="cursor-pointer self-end rounded-lg bg-amber-300 px-4 py-3 text-base font-semibold text-black disabled:opacity-60"
        >
          Check stock
        </button>
        <p className="text-xs text-gray-400 sm:col-span-2">
          Use “demo” with Easy Entry for sample data. The live plugin receives
          your search terms. Leave personal details out.
        </p>
      </form>
      <section className="space-y-4" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-zinc-900 p-1">
            {["stock", "order"].map((m) => (
              <button
                key={m}
                aria-pressed={mode === m}
                onClick={() => switchMode(m)}
                className={
                  "cursor-pointer rounded-lg px-4 py-2 text-sm font-medium " +
                  (mode === m ? "bg-emerald-200 text-black" : "text-gray-300")
                }
              >
                {m === "stock" ? "In stock" : "To order"}
              </button>
            ))}
          </div>
          {result && (
            <span className="font-mono text-sm text-emerald-200">
              {result.count} / 512 tokens
            </span>
          )}
        </div>
        <p className="break-words text-sm text-gray-400">
          {params.site === "demo" ? "Sample shop" : params.site} ·{" "}
          {params.q || "All products"} ·{" "}
          {mode === "stock" ? "Available at last check" : "Waiting required"}
        </p>
        {loading && <p>Reading catalog…</p>}
        {error && (
          <p role="alert" className="text-amber-200">
            {error}
          </p>
        )}
        {result && (
          <>
            <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-zinc-900/50">
              {!result.items.length && (
                <p className="p-5">
                  No matches on this page.
                  {mode === "stock" && !result.next
                    ? " Check To order only if you can wait."
                    : ""}
                </p>
              )}
              {result.items.map((p) => (
                <article
                  key={p.id}
                  className="flex flex-wrap items-start justify-between gap-3 p-5"
                >
                  <div className="min-w-0 break-words">
                    <h2 className="font-semibold">{p.name}</h2>
                    <p className="mt-1 text-xs text-gray-400">
                      {p.sku || p.id} · Checked {p.checked_at.slice(0, 10)}
                    </p>
                    {p.options && (
                      <p className="text-sm">
                        {Object.values(p.options).join(" · ")}
                      </p>
                    )}
                    {p.sponsored && (
                      <p className="text-sm text-amber-200">
                        Sponsored by {p.sponsored.sponsor}
                      </p>
                    )}
                  </div>
                  <span className="rounded-full border border-white/15 px-3 py-1 text-xs capitalize">
                    {p.availability.replaceAll("_", " ")}
                  </span>
                </article>
              ))}
            </div>
            <div className="flex justify-between gap-2 text-sm text-emerald-200">
              <a href={result.url}>View agent JSON ↗</a>
              {after > 0 && (
                <button onClick={() => setAfter(0)}>First page</button>
              )}
              {result.next !== null && (
                <button onClick={() => setAfter(result.next!)}>
                  Next page →
                </button>
              )}
            </div>
            <p className="text-sm text-gray-400">
              {result.source === "demo"
                ? "Fictional inventory for testing."
                : result.source === "snapshot"
                  ? "This snapshot reflects the last export. Recheck availability with the store."
                  : "Live store response. Confirm delivery and terms with the merchant."}{" "}
              Token counts cover this JSON page only.
            </p>
            <Ratings
              key={result.url}
              site={params.site}
              receipt={result.receipt}
            />
            {result.source === "live" && !result.receipt && (
              <p className="text-sm text-gray-400">
                No rating receipt was available for this response.
              </p>
            )}
          </>
        )}
      </section>
    </div>
  );
}
