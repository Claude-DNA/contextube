"use client";
import { inventoryMode } from "@/lib/store-catalog";
import { Calculator } from "../efficiency/Calculator";
import { Interpret } from "./Interpret";
import { useState } from "react";
import {
  archive,
  buildPackage,
  draft,
  type Draft,
  type Results,
} from "@/lib/entry-package";
import { LAYERS } from "@/lib/layers";
import { STORE_LAYERS, emptyCommerce } from "@/lib/commerce";
import { ProductContext } from "./ProductContext";

const input =
  "block w-full mt-1 rounded border border-gray-700 bg-gray-900 p-2";
const button =
  "rounded-full bg-amber-400 px-5 py-2 font-semibold text-black hover:bg-amber-300 disabled:opacity-40";
type Scope = {
  website: string;
  include: string[];
  exclude: string[];
  all: boolean;
  authorized: boolean;
};
export function EasyEntry({ scope }: { scope: Scope }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [rows, setRows] = useState<Draft[]>([]);
  const [name, setName] = useState("");
  const [approved, setApproved] = useState(false);
  const [store, setStore] = useState(false);
  const [error, setError] = useState("");
  const total = rows.filter((r) => r.selected).length;
  function edit(i: number, patch: Partial<Draft>) {
    setApproved(false);
    setError("");
    setRows((prev) =>
      prev.map((row, j) => (i === j ? { ...row, ...patch } : row)),
    );
  }
  async function start() {
    setError("");
    if (!scope.authorized || (!scope.all && !scope.include.length))
      return setError(
        "Choose the content scope and confirm authorization above.",
      );
    let site: URL;
    try {
      site = new URL(scope.website);
      if (
        site.protocol !== "https:" ||
        site.search ||
        site.hash ||
        site.username ||
        site.password ||
        site.port
      )
        throw Error();
    } catch {
      return setError(
        "Enter a public HTTPS URL without credentials, custom ports, a query or a fragment.",
      );
    }
    setBusy(true);
    setApproved(false);
    setMessage("");
    try {
      const response = await fetch("/api/entry/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(scope),
      });
      const data: Results & { error?: string } = await response.json();
      if (!response.ok) throw Error(data.error || "Scan failed.");
      setName(site.hostname);
      const drafts = data.pages.map((page) => draft(page));
      const products = drafts.filter((d) => d.commerce).length;
      setRows(drafts);
      setStore(products > 0);
      setMessage(
        [
          data.pages.length + " pages available for review.",
          products
            ? products +
              (products === 1 ? " product page" : " product pages") +
              " found, so store mode is on."
            : "",
          data.limited
            ? "Scan limit reached. Narrow the scope for more pages."
            : "",
          data.skipped.length
            ? "Skipped or redirected: " + data.skipped.join(", ")
            : "",
          !data.pages.length
            ? "Check the scope, canonical URLs and robots.txt. Pages need readable text in the initial HTML."
            : "",
        ].join(" "),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Scan failed.");
    } finally {
      setBusy(false);
    }
  }
  async function save(zip: boolean) {
    if (!approved || !total) return;
    setBusy(true);
    setError("");
    try {
      const pkg = await buildPackage(rows, name, store);
      const blob = zip
        ? new Blob([new Uint8Array(archive(pkg))], { type: "application/zip" })
        : new Blob([JSON.stringify(pkg)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = zip ? "contextube-site.zip" : "contextube-validation.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not build the package.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mt-8 rounded-xl border border-gray-800 p-6 space-y-4">
      <h2 className="text-2xl font-bold">Easy Entry</h2>
      <p className="text-sm text-gray-400">
        Scan up to 10 public HTTPS pages, starting at your URL or included
        paths. The server reads HTML and robots.txt without signing in or
        running scripts. Drafts stay in this tab. Changing the scope clears your
        edits. Future updates require a new scan.
      </p>
      {rows.length === 0 && (
        <button className={button} disabled={busy} onClick={start}>
          {busy ? "Scanning…" : "Scan website"}
        </button>
      )}
      <p role="status" className="break-words">
        {message}
      </p>
      {rows.length > 0 && (
        <>
          <label className="block">
            Website title
            <input
              className={input}
              maxLength={300}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setApproved(false);
              }}
            />
          </label>
          <label className="flex gap-2 items-start rounded-lg border border-amber-300/40 p-3">
            <input
              type="checkbox"
              checked={store}
              onChange={(e) => {
                setStore(e.target.checked);
                setApproved(false);
              }}
            />
            <span>
              Store mode: add product context for AI shopping assistants
              <span className="block text-sm text-gray-400">
                Product pages get fields for who each product suits, what it
                solves, what it works with, cheaper options and when to avoid
                it, so assistants can match products to what their person
                needs.
              </span>
            </span>
          </label>
          <p>
            Selected {total} of {rows.length}. Review each draft. These
            suggestions use excerpts and links. Add your own interpretation and
            check references to excluded pages.
          </p>
          <details className="rounded-xl border border-gray-700 p-4">
            <summary className="cursor-pointer font-semibold text-amber-300">Token efficiency calculator</summary>
            <p className="my-3 text-sm text-gray-400">Compare extracted text and draft layers for one selected page. This preview simulates retrieval using the text layers only. Separate product fields and images are excluded.</p>
            <Calculator samples={rows.filter(r=>r.selected).map(r=>({title:r.title||r.url,store:store&&!!r.commerce,body:r.body,truncated:r.truncated,chunks:r.layers.map((text,k)=>({text,layer:k+1,source_quote:k===1?r.quote:null}))}))}/>
          </details>
          {store && <p className="text-sm text-gray-300">Selected products · {rows.filter(r=>r.selected && inventoryMode(r.commerce?.product.availability)==="stock").length} in stock · {rows.filter(r=>r.selected && inventoryMode(r.commerce?.product.availability)==="order").length} to order · {rows.filter(r=>r.selected && r.commerce && !inventoryMode(r.commerce.product.availability)).length} outside both catalogs. Confirm availability before export.</p>}
          {rows.map((row, i) => (
            <article
              key={row.url}
              className="rounded-lg border border-gray-700 p-4 space-y-2"
            >
              <label className="flex gap-3 items-center break-all">
                <input
                  type="checkbox"
                  checked={row.selected}
                  onChange={(e) => edit(i, { selected: e.target.checked })}
                />
                {row.url}
                {store && row.commerce && (
                  <span className="rounded-full bg-amber-300/20 px-2 text-xs text-amber-200">
                    Product
                  </span>
                )}
              </label>
              <details>
                <summary className="cursor-pointer text-amber-300 break-words">
                  {row.title || "Untitled"} · Review layers
                </summary>
                <div className="space-y-3 mt-4">
                  <label className="block">
                    Page title
                    <input
                      className={input}
                      maxLength={300}
                      value={row.title}
                      onChange={(e) => edit(i, { title: e.target.value })}
                    />
                  </label>
                  <label className="block">
                    Rights
                    <select
                      className={input}
                      value={row.rights}
                      onChange={(e) =>
                        edit(i, { rights: e.target.value as Draft["rights"] })
                      }
                    >
                      <option value="own">My work</option>
                      <option value="public_domain">Public domain</option>
                      <option value="copyrighted">
                        Copyrighted with permission
                      </option>
                    </select>
                  </label>
                  {store &&
                    (row.commerce ? (
                      <>
                        <ProductContext
                          key={row.url + ":" + row.rev}
                          value={row.commerce}
                          onChange={(commerce) => edit(i, { commerce })}
                        />
                        <button
                          className="text-sm underline"
                          onClick={() => edit(i, { commerce: null })}
                        >
                          This page is not a product
                        </button>
                      </>
                    ) : (
                      <button
                        className="text-amber-300 underline"
                        onClick={() =>
                          edit(i, {
                            commerce: emptyCommerce({ name: row.title }),
                            rev: row.rev + 1,
                          })
                        }
                      >
                        Describe this page as a product
                      </button>
                    ))}
                  <Interpret
                    row={row}
                    store={store && !!row.commerce}
                    apply={(patch) => edit(i, { ...patch, rev: row.rev + 1 })}
                  />
                  <details>
                    <summary className="cursor-pointer">
                      View extracted text
                      {row.truncated ? " (first 24,000 characters)" : ""}
                    </summary>
                    <p className="max-h-64 overflow-auto break-words text-sm">
                      {row.body}
                    </p>
                  </details>
                  {LAYERS.map(({ n, name }) => (
                    <div key={n}>
                      <label className="block">
                        L{n} ·{" "}
                        {store && row.commerce
                          ? STORE_LAYERS[n - 1].name
                          : name}
                        {store && row.commerce && (
                          <span className="block text-xs text-gray-400">
                            {STORE_LAYERS[n - 1].hint}
                          </span>
                        )}
                        <textarea
                          rows={3}
                          className={input}
                          maxLength={4000}
                          value={row.layers[n - 1]}
                          onChange={(e) =>
                            edit(i, {
                              layers: row.layers.map((t, k) =>
                                k === n - 1 ? e.target.value : t,
                              ),
                            })
                          }
                        />
                      </label>
                      {n === 2 && (
                        <label className="block">
                          Exact source quote
                          <textarea
                            className={input}
                            maxLength={300}
                            value={row.quote}
                            onChange={(e) => edit(i, { quote: e.target.value })}
                          />
                        </label>
                      )}
                    </div>
                  ))}
                </div>
              </details>
            </article>
          ))}
          <label className="flex gap-2 items-start">
            <input
              type="checkbox"
              checked={approved}
              onChange={(e) => setApproved(e.target.checked)}
            />
            I reviewed the selected pages, rights and layers and approve them
            for public export.
          </label>
          <div className="flex flex-wrap gap-3">
            <button
              className={button}
              disabled={!approved || !total || busy || !name.trim()}
              onClick={() => save(true)}
            >
              Download deployment ZIP
            </button>
            <button
              className="text-amber-300 disabled:opacity-40"
              disabled={!approved || !total || busy || !name.trim()}
              onClick={() => save(false)}
            >
              Download validation JSON
            </button>
          </div>
          <p className="text-sm text-gray-400">
            Both downloads run the v1 validator. Extract the ZIP at your website
            root, preserving the hidden .well-known folder. Check for existing
            files before replacing them. Use the JSON below for a separate
            check.
          </p>
          <button
            className="underline"
            disabled={busy}
            onClick={() => {
              if (confirm("Discard drafts and start over?")) {
                setRows([]);
                setMessage("");
                setError("");
              }
            }}
          >
            Discard drafts
          </button>
        </>
      )}
      {error && (
        <p role="alert" className="text-red-300 break-words">
          {error}
        </p>
      )}
    </section>
  );
}
