import evidence from "./evidence.json";
import adaptive from "./adaptive.json";
import { AdaptiveDemo } from "./AdaptiveDemo";
import { readFileSync } from "node:fs";
import Link from "next/link";
import { Calculator } from "./Calculator";
import raven from "../../../seed/the-raven.json";
import results from "./summary.json";
export const metadata = {
  title: "Token efficiency calculator",
  description:
    "Measure retrieved tokens and check whether the evidence survives a smaller budget.",
};
export default function Efficiency() {
  const sample = {
    title: "The Raven · Edgar Allan Poe",
    body: readFileSync("seed/sources/the-raven.txt", "utf8"),
    chunks: raven.chunks.map((c) => ({
      layer: c.layer,
      text: c.text,
      ...("extract" in c ? { extract: c.extract } : {}),
      ...("source_quote" in c ? { source_quote: c.source_quote } : {}),
    })),
  };
  return (
    <main className="mx-auto max-w-4xl w-full px-5 pt-24 pb-20 space-y-10">
      <header className="space-y-4">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-300">
          Contextube · Efficiency lab
        </p>
        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight">
          Token efficiency calculator
        </h1>
        <p className="max-w-2xl leading-relaxed text-gray-300">
          Test how much an agent needs to read to answer one question. Compare
          the full text with selected passages and five-layer context. Check
          whether a smaller input still contains the evidence.
        </p>
        <Link
          href="/entry#scan"
          className="inline-block rounded-full border border-amber-300/50 px-5 py-2 text-amber-200"
        >
          Measure my website →
        </Link>
        <p className="text-sm text-gray-400">
          Scan your site in Easy Entry, then open the calculator above the page
          list.
        </p>
      </header>
      <Calculator samples={[sample]} demo />
      <AdaptiveDemo />
      <section className="space-y-4" id="evidence">
        <h2 className="text-2xl font-bold">Finding supporting passages</h2>
        <p className="text-gray-300">We tested 207 questions on seven works. Evidence mode gives uncommon words more weight when they occur together. The simulated reader pauses when one source passage contains all the key terms and checks the reference phrase only afterward.</p>
        <div className="overflow-x-auto rounded-xl border border-gray-800">
          <table className="w-full text-right text-sm tabular-nums">
          <thead className="text-gray-400"><tr>{["Budget","Adaptive hits","Evidence hits at review or end","Fixed Navigator hits","Early reviews","Missed by stopping early"].map(h=><th className="p-3" key={h}>{h}</th>)}</tr></thead>
          <tbody>{evidence.map(r=><tr key={r.budget} className="border-t border-gray-800"><td className="p-3">{r.budget}</td><td className="p-3">{adaptive.find(a=>a.budget===r.budget)?.hits}</td><td className="p-3 text-emerald-300">{r.retained}</td><td className="p-3">{results.find(a=>a.budget===r.budget)?.navigator.hits}</td><td className="p-3">{r.earlyReviews}</td><td className="p-3">{r.premature}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="text-sm text-gray-400">A hit means the reference phrase appeared in a single field. Early misses count phrases available on a later page. This small sample cannot establish answer accuracy. <a className="text-blue-400" href="/evidence-results.json" download>Download evidence results</a></p>
      </section>
      <section className="space-y-4">
        <h2 className="text-2xl font-bold">Stopping early</h2>
        <p className="text-gray-300">This simulation stops as soon as a known reference phrase appears. An agent without the reference may stop too soon or keep reading. Each request counts the question, returned text and any repeated cursor. A miss adds a full reread in the last column.</p>
        <div className="overflow-x-auto rounded-xl border border-gray-800">
          <table className="w-full text-right text-sm tabular-nums">
          <thead className="text-gray-400"><tr>{["Budget","Phrase found","Read all pages","Stop early","Savings with retries"].map(h=><th className="p-3" key={h}>{h}</th>)}</tr></thead>
          <tbody>{adaptive.map(r=><tr key={r.budget} className="border-t border-gray-800"><td className="p-3">{r.budget}</td><td className="p-3">{r.hits} / {r.eligible}</td><td className="p-3">{r.all.toLocaleString("en-US")}</td><td className="p-3">{r.early.toLocaleString("en-US")}</td><td className="p-3 text-emerald-300">{r.netReduction}%</td></tr>)}</tbody>
          </table>
        </div>
        <p className="text-sm text-gray-400">Token totals cover 207 questions. Savings compare against reading the full works. Fixed Navigator retained more reference phrases at each tested budget. <a className="text-blue-400" href="/adaptive-results.json" download>Download adaptive results</a></p>
      </section>
      <section className="space-y-4">
        <h2 className="text-2xl font-bold">
          How often did the evidence survive?
        </h2>
        <p className="text-gray-300">
          We ran 213 questions across seven works. For 207 questions we found
          the reference phrase in the original work. The other six were excluded
          from scoring. A miss adds one full-text retry, including the question
          again.
        </p>
        <div className="overflow-auto rounded-xl border border-gray-800">
          <table className="text-sm w-full text-right tabular-nums">
            <thead className="text-gray-400 bg-gray-900">
              <tr>
                {[
                  "Budget",
                  "Method",
                  "Phrase found",
                  "Total with retries",
                  "Reduction",
                ].map((h) => (
                  <th key={h} className="p-3 whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {results.flatMap((row) =>
                (["search", "layered", "navigator"] as const).map((method) => (
                  <tr
                    key={row.budget + method}
                    className="border-t border-gray-800"
                  >
                    <td className="p-3">{row.budget}</td>
                    <td
                      className={
                        "p-3 whitespace-nowrap " +
                        (method === "search"
                          ? "text-sky-300"
                          : method === "navigator" ? "text-emerald-300" : "text-amber-300")
                      }
                    >
                      {method === "search" ? "Passages" : method === "navigator" ? "Navigator" : "Layers + passages"}
                    </td>
                    <td className="p-3">
                      {row[method].hits} / {row.eligible}
                    </td>
                    <td className="p-3">
                      {row[method].retry.toLocaleString("en-US")}
                    </td>
                    <td className="p-3">{row[method].netReduction}%</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-gray-400">
          Baseline for each budget · {results[0].full.toLocaleString("en-US")}{" "}
          full-text input tokens. A phrase match can miss a correct paraphrase
          or include a quote out of context. These are retrieval measurements on
          books, stories and an essay. Store results and answer accuracy require
          separate tests.
        </p>
        <details className="rounded-xl border border-gray-800 p-4 text-sm leading-relaxed text-gray-300">
          <summary className="cursor-pointer font-semibold text-white">
            How the test works
          </summary>
          <p className="mt-3">
            The two baselines rank overlapping 95-word source passages by
            question terms. The layered method also considers editorial chunks
            and pays for a short navigation guide. The verifier sees the
            required phrases only after selection. It ignores punctuation, case
            and extra whitespace. Navigator ranks overlapping 72-word passages and notes by question terms, adjacent word pairs and likely intent. It can favor an overview or a connection even when the source fits.
          </p>
          <p className="mt-2">
            Each trial simulates one independent request. The retry assumes a
            separate request whenever any required phrase is missing. We count
            the question and delivered text using o200k_base. Preparation,
            system prompts, chat history, tool wrappers, generation, model
            reasoning and caching are excluded. No conversion to CT or dollars
            is implied.
          </p>
          <a
            href="/efficiency-results.json"
            download
            className="mt-3 inline-block text-sky-300 underline"
          >
            Download question-level measurements
          </a>
        </details>
      </section>
    </main>
  );
}
