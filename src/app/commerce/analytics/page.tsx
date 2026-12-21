"use client";
import { useMemo, useState } from "react";
import { Optimizer } from "./Optimizer";
import Link from "next/link";
import {
  advice,
  analyze,
  sampleReport,
  summarize,
  type Analysis,
} from "@/lib/merchant-analytics";

const fmt = (v: number) => v.toLocaleString("en-US");
function Dashboard({ data }: { data: Analysis }) {
  const { gaps, products, affected, reads, missing } = useMemo(
    () => summarize(data.checks),
    [data],
  );
  const [filter, setFilter] = useState("");
  const shown = gaps.filter((g) => !filter || g.field === filter);
  const ratings = data.ratings;
  function download() {
    const tasks = shown.flatMap((g) =>
      g.items.map((i) => ({
        product: i.name,
        id: i.id,
        field: g.field,
        missing: i.missing,
        checks: i.reads,
        action: advice[g.field][1],
      })),
    );
    const url = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              source: data === sampleReport ? "Sample shop" : data.name,
              period: data.window,
              truncated: data.truncated,
              tasks,
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "contextube-actions.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  return (
    <>
      <section className="rounded-2xl border border-emerald-300/20 bg-emerald-950/40 p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-medium break-all">
            {data === sampleReport ? "Sample shop · Fictional data" : data.name}
          </h2>
          <span className="text-sm text-emerald-100">{data.window}</span>
        </div>
        {data.truncated && (
          <p className="text-amber-200">
            Partial export. These figures cover the top 5,000 product and field
            pairs only.
          </p>
        )}
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
          {[
            [products, "Products"],
            [affected, "Products to review"],
            [reads, data.live ? "Field reads" : "Catalog checks"],
            [missing, data.live ? "Blank field reads" : "Issues found"],
          ].map(([v, label]) => (
            <div key={label}>
              <p className="text-3xl font-semibold tabular-nums">
                {fmt(Number(v))}
              </p>
              <p className="mt-1 text-sm text-zinc-300">{label}</p>
            </div>
          ))}
        </div>
        <p className="text-sm text-zinc-300">
          {data.live
            ? "Each field in a returned layer counts once per product. Repeated requests count again. Blank fields may be intentional."
            : "This checks the exported product records locally. Offers older than seven days are flagged for review. A missing brand or SKU may be intentional."}
        </p>
      </section>
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-semibold">
            {data.live ? "Where details were missing" : "Catalog review"}
          </h2>
          {gaps.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <select
                aria-label="Filter by field"
                className="p-2 rounded-lg bg-zinc-900 border border-white/15"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="">All fields</option>
                {gaps.map((g) => (
                  <option key={g.field} value={g.field}>
                    {advice[g.field][0]}
                  </option>
                ))}
              </select>
              <button
                className="cursor-pointer text-emerald-200 underline underline-offset-4"
                onClick={download}
              >
                Download actions
              </button>
            </div>
          )}
        </div>
        {!gaps.length && (
          <p className="text-zinc-300">
            {reads
              ? "No issues found in these checks."
              : "No layer reads recorded. Enable counts and request a product layer to begin."}
          </p>
        )}
        {gaps.length > 0 && (
          <p className="text-sm text-zinc-400">
            Sorted by frequency. Open a field to see affected products and
            suggested edits.
          </p>
        )}
        <div className="divide-y divide-white/10 rounded-2xl bg-zinc-900/70">
          {shown.map((g) => (
            <details key={g.field} className="group p-5">
              <summary className="cursor-pointer list-none">
                <div className="flex gap-3 justify-between items-center">
                  <span className="font-semibold">{advice[g.field][0]}</span>
                  <span className="ml-auto text-sm tabular-nums text-zinc-300">
                    {fmt(g.missing)} of {fmt(g.reads)}{" "}
                    {data.live ? "blank" : "flagged"}
                  </span>
                  <span className="text-emerald-200 group-open:rotate-180">
                    ⌄
                  </span>
                </div>
                <div className="mt-3 h-1.5 rounded-full bg-zinc-700">
                  <div
                    className="h-full rounded-full bg-amber-300"
                    style={{ width: (100 * g.missing) / g.reads + "%" }}
                  />
                </div>
              </summary>
              <p className="mt-4 text-emerald-100">{advice[g.field][1]}</p>
              <ul className="mt-3 max-h-60 overflow-y-auto text-sm text-zinc-300">
                {g.items.map((i) => (
                  <li
                    key={i.id}
                    className="py-2 flex justify-between gap-3 border-t border-white/10"
                  >
                    <span className="break-all">{i.name}</span>
                    {data.live && (
                      <span className="shrink-0">
                        {i.missing} / {i.reads}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </section>
      <Optimizer data={data} />
      <section className="space-y-3">
        <h2 className="text-2xl font-semibold">Agent ratings</h2>
        {ratings?.reports ? (
          <>
            <p className="text-sm text-zinc-400">
              {fmt(ratings.reports)} optional store-wide reports. Skipped scores
              are excluded. Ratings cannot be linked to a specific product or
              missing field.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {(["relevance", "completeness", "accuracy"] as const).map((k) => {
                const { sum, count } = ratings[k];
                return (
                  <div
                    key={k}
                    className="rounded-xl border border-white/15 p-4"
                  >
                    <p className="capitalize text-zinc-300">{k}</p>
                    <p className="my-2 text-2xl font-semibold">
                      {count ? (sum / count).toFixed(2) + " / 5" : "No scores"}
                    </p>
                    <p className="text-sm text-zinc-400">
                      {fmt(count)} scored · {fmt(ratings.reports - count)}{" "}
                      skipped
                    </p>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <p className="text-zinc-400">
            {data.live
              ? "No ratings available for this period."
              : "Static catalog files contain no interaction ratings."}
          </p>
        )}
      </section>
    </>
  );
}
export default function Analytics() {
  const [data, setData] = useState<Analysis | null>(sampleReport);
  const [session, newSession] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function load(file: File) {
    newSession((v) => v + 1);
    setBusy(true);
    setMessage("");
    setData(null);
    try {
      if (file.size > 10 * 1024 * 1024)
        throw Error("Choose a JSON file smaller than 10 MB.");
      setData(analyze(JSON.parse(await file.text())));
    } catch (e) {
      setMessage(
        e instanceof SyntaxError
          ? "Invalid JSON. Select the exported JSON file, not a ZIP."
          : e instanceof Error
            ? e.message
            : "Could not read the file.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mx-auto max-w-4xl space-y-8 px-5 pb-20 pt-24">
      <Link className="text-sm text-zinc-400" href="/commerce">
        ← Commerce Navigator
      </Link>
      <header className="space-y-4">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">
          Merchant Analytics
        </h1>
        <p className="text-zinc-300">
          Find product details that agents couldn’t read, or check a catalog
          before publication.
        </p>
        <div className="flex flex-wrap gap-4 items-center">
          <label className="relative cursor-pointer rounded-xl bg-amber-300 px-5 py-3 font-semibold text-black focus-within:ring-2 ring-white">
            {busy ? "Reading…" : "Open report or catalog"}
            <input
              className="absolute inset-0 opacity-0 w-full cursor-pointer"
              type="file"
              disabled={busy}
              accept=".json,application/json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void load(f);
              }}
            />
          </label>
          {data?.checks.some((c) => c.missing > 0) && (
            <a className="text-emerald-200 underline" href="#optimizer">
              Review suggestions ↓
            </a>
          )}
          {data !== sampleReport && !busy && (
            <button
              className="cursor-pointer text-emerald-200"
              onClick={() => {
                newSession((v) => v + 1);
                setData(sampleReport);
                setMessage("");
              }}
            >
              Show sample
            </button>
          )}
        </div>
        <p className="text-sm text-zinc-400">
          Files stay in this tab. Studio sees selected source text only if you
          open the AI rewrite tool. Open a WooCommerce analytics export or the
          validation JSON from Easy Entry.
        </p>
        {message && (
          <p role="alert" className="text-amber-200">
            {message}
          </p>
        )}
      </header>
      <details className="rounded-xl border border-white/15 p-4 text-sm text-zinc-300">
        <summary className="cursor-pointer font-medium text-white">
          How to get your data
        </summary>
        <div className="space-y-3 pt-4">
          <p>
            <b>Easy Entry</b> · Enable store mode, review your products and
            select Download validation JSON in{" "}
            <Link className="text-emerald-200 underline" href="/entry">
              Easy Entry
            </Link>
            .
          </p>
          <p>
            <b>WooCommerce pilot</b> · Test on a staging store first. Install{" "}
            <a
              className="text-emerald-200 underline"
              href="https://raw.githubusercontent.com/Claude-DNA/contextube/8f43504bb81d7129acbf0b24a28fbe3a4747eabd/public/contextube-commerce.zip"
            >
              Contextube Commerce
            </a>{" "}
            and the{" "}
            <a
              className="text-emerald-200 underline"
              href="/downloads/contextube-analytics.zip"
            >
              Merchant Analytics add-on
            </a>
            . Approve products and enable the catalog in WooCommerce →
            Contextube. Ratings are optional.
          </p>
          <p>
            Enable field counts in WooCommerce → Merchant Analytics. After
            product layer requests arrive, choose Download analytics JSON there.
            The store keeps daily counts for 30 UTC dates and runs scheduled
            cleanup. Requests served from a cache may be missed.
          </p>
        </div>
      </details>
      {data && <Dashboard key={session} data={data} />}
    </div>
  );
}
