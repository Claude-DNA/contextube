"use client";
import { useMemo, useState, useEffect, useRef } from "react";
import {
  approvedRows,
  offerFor,
  isOffer,
  revisedCatalog,
  suggest,
  tasksFor,
  validateOffer,
  validText,
  type Drafts,
  type Field,
  type Offer,
} from "@/lib/catalog-optimizer";
import { advice, sampleReport, type Analysis } from "@/lib/merchant-analytics";
import { AVAILABILITY } from "@/lib/commerce";
import { STUDIO_URL } from "@/lib/studio";
import { archive } from "@/lib/entry-package";

const box =
  "block w-full mt-2 rounded-lg border border-white/20 bg-black/40 p-3 text-base text-white";
const button =
  "cursor-pointer rounded-lg border border-white/20 px-3 py-2 text-sm disabled:opacity-40 disabled:cursor-default hover:border-emerald-300";
function save(name: string, file: Blob) {
  const url = URL.createObjectURL(file),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function StudioDraft({
  source,
  field,
  id,
  apply,
}: {
  source: string;
  field: Field;
  id: string;
  apply: (s: string) => void;
}) {
  const popup = useRef<Window | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<{ value: string; quote: string }>();
  useEffect(() => {
    const origin = new URL(STUDIO_URL).origin;
    function receive(e: MessageEvent) {
      if (!popup.current || e.origin !== origin || e.source !== popup.current)
        return;
      if (e.data?.kind === "wallet-ready")
        popup.current.postMessage(
          {
            kind: "entry-page",
            page: {
              body: source,
              title: "Product " + id,
              url: "Product " + id,
            },
          },
          origin,
        );
      if (e.data?.kind === "entry-result") {
        const d = e.data.draft,
          value = d?.layers?.[1];
        popup.current = null;
        setPending(false);
        if (
          Array.isArray(d?.layers) &&
          typeof value === "string" &&
          validText(field, value) &&
          typeof d.quote === "string" &&
          d.quote.trim() &&
          d.quote.length <= 240 &&
          source.includes(d.quote)
        )
          setDraft({ value, quote: d.quote });
        else
          setError(
            "Studio did not return a usable description and matching quote.",
          );
      }
    }
    window.addEventListener("message", receive);
    const timer = setInterval(() => {
      if (popup.current?.closed) {
        popup.current = null;
        setPending(false);
      }
    }, 1000);
    return () => {
      window.removeEventListener("message", receive);
      clearInterval(timer);
      popup.current = null;
    };
  }, [id, source, field]);
  return (
    <div className="my-3 space-y-2 text-sm text-zinc-300">
      <p>
        Optional AI rewrite. Opening Studio shares this product ID and the
        source box above. Choose whether to send them to your provider using
        credits or your key.
      </p>
      <button
        className={button}
        disabled={!source.trim()}
        onClick={() => {
          if (popup.current && !popup.current.closed) {
            popup.current.focus();
            return;
          }
          popup.current = window.open(
            STUDIO_URL + "/wallet",
            "_blank",
            "popup,width=800,height=850",
          );
          setError(popup.current ? "" : "Allow pop-ups for Studio.");
          setPending(!!popup.current);
        }}
      >
        {pending ? "Return to Studio" : "Draft with Studio AI ↗"}
      </button>
      {draft && (
        <div className="space-y-2 break-words">
          <p>{draft.value}</p>
          <blockquote className="border-l-2 pl-3">“{draft.quote}”</blockquote>
          <button
            className={button}
            onClick={() => {
              apply(draft.value);
              setDraft(undefined);
            }}
          >
            Use as draft
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function Optimizer({ data }: { data: Analysis }) {
  const tasks = useMemo(() => tasksFor(data), [data]);
  const [index, setIndex] = useState(0);
  const [drafts, setDrafts] = useState<Drafts>({});
  const [offers, setOffers] = useState<Record<string, Offer>>({});
  const [error, setError] = useState("");
  const task = tasks[index];
  if (!task) return null;
  const { id, fields, product } = task;
  const draft = drafts[id] ?? { source: task.source, edits: {} };
  const source = draft.source;
  const matches = suggest(source, fields);
  const offer =
    product && fields.some(isOffer)
      ? (offers[id] ?? offerFor(product))
      : undefined;
  const rows = approvedRows(tasks, drafts);
  const count =
    rows.length + Object.values(offers).filter((o) => o.approvedAt).length;
  function edit(field: Field, value: string, approved = false) {
    setError("");
    setDrafts({
      ...drafts,
      [id]: { source, edits: { ...draft.edits, [field]: { value, approved } } },
    });
  }
  function updateOffer(patch: Partial<Offer>) {
    if (offer)
      setOffers({
        ...offers,
        [id]: { ...offer, approvedAt: undefined, ...patch },
      });
    setError("");
  }
  function download(zip: boolean) {
    setError("");
    try {
      if (data.catalog) {
        const pkg = revisedCatalog(data.catalog, tasks, drafts, offers);
        if (zip)
          save(
            "contextube-site.zip",
            new Blob([new Uint8Array(archive(pkg))], {
              type: "application/zip",
            }),
          );
        else
          save(
            "contextube-validation.json",
            new Blob([JSON.stringify(pkg)], { type: "application/json" }),
          );
      } else {
        const demo = data === sampleReport;
        save(
          demo ? "sample-edits.json" : "contextube-edits.json",
          new Blob(
            [
              JSON.stringify(
                {
                  format: "contextube-edits/1",
                  demo,
                  storeId: data.storeId,
                  edits: rows,
                },
                null,
                2,
              ),
            ],
            { type: "application/json" },
          ),
        );
      }
    } catch {
      setError(
        "Could not validate these changes. Check the approved fields before exporting.",
      );
    }
  }
  return (
    <section
      id="optimizer"
      className="scroll-mt-24 rounded-2xl border border-emerald-300/25 bg-zinc-900/50 p-5 sm:p-7 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-semibold">AI Catalog Optimizer</h2>
        <span className="text-sm text-emerald-200">{count} approved</span>
      </div>
      <p className="text-sm text-zinc-300">
        Review products in order of missing information. The local model selects
        sentences from your source. Confirm each suggestion against current
        facts. Nothing publishes automatically.
      </p>
      <label className="block text-sm">
        Product to review
        <select
          className={box}
          value={index}
          onChange={(e) => {
            setIndex(Number(e.target.value));
            setError("");
          }}
        >
          {tasks.map((t, i) => (
            <option key={t.id} value={i}>
              {t.name.slice(0, 90)} · {t.missing}{" "}
              {data.live ? "blank reads" : "issues"}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        Source text for {task.name}
        <textarea
          key={id}
          className={box}
          rows={5}
          maxLength={12000}
          placeholder="Paste current product details or policies here. Use one fact per line, such as SKU or Brand followed by a colon and the value."
          value={source}
          onChange={(e) => {
            setDrafts({
              ...drafts,
              [id]: { source: e.target.value, edits: {} },
            });
            setError("");
          }}
        />
      </label>
      <p className="text-xs text-zinc-400">
        Changing the source resets this product’s text drafts and approvals.
        English suggestions are generated in this tab. Check nearby conditions,
        exceptions and exclusions.
      </p>
      {fields
        .filter((f) => !isOffer(f))
        .map((field) => {
          const value = draft.edits[field]?.value ?? matches[field] ?? "";
          const approved = !!draft.edits[field]?.approved;
          const title = advice[field][0];
          return (
            <div
              key={id + field}
              className="space-y-2 border-t border-white/10 pt-4"
            >
              <div className="flex flex-wrap justify-between gap-2">
                <h3 className="font-semibold">{title}</h3>
                <span className="text-sm text-emerald-200">
                  {approved
                    ? "Approved"
                    : draft.edits[field]
                      ? "Edited"
                      : matches[field]
                        ? "From source"
                        : "Needs input"}
                </span>
              </div>
              <p className="text-sm text-zinc-400">{advice[field][1]}</p>
              {(field === "summary" || field === "description") && (
                <StudioDraft
                  key={id + field + source}
                  id={id}
                  field={field}
                  source={source}
                  apply={(s) => edit(field, s)}
                />
              )}
              <textarea
                className={box}
                aria-label={title + " draft"}
                rows={2}
                value={value}
                onChange={(e) => edit(field, e.target.value)}
                placeholder="No source match. Enter a verified value or leave blank."
              />
              {value.trim() && !validText(field, value) && (
                <p className="text-sm text-amber-200">
                  Use plain text within the field length limit.
                </p>
              )}
              <label className="flex gap-2 text-sm items-center">
                <input
                  className="accent-emerald-300 size-4"
                  type="checkbox"
                  checked={approved}
                  disabled={!validText(field, value)}
                  onChange={(e) => edit(field, value, e.target.checked)}
                />
                Approve {title.toLowerCase()}
              </label>
            </div>
          );
        })}
      {offer && product && (
        <div className="space-y-3 border-t border-white/10 pt-4">
          <h3 className="font-semibold">Verify the current offer</h3>
          <p className="text-sm text-zinc-300">
            Price and stock share a check date. Verify both before updating it.
            Existing details are prefilled. Check any manually written layer
            text for conflicts.
          </p>
          <div className="grid sm:grid-cols-3 gap-3">
            <label>
              Price
              <input
                className={box}
                value={offer.amount}
                inputMode="decimal"
                onChange={(e) => updateOffer({ amount: e.target.value })}
              />
            </label>
            <label>
              Currency
              <input
                className={box}
                placeholder="CAD"
                value={offer.currency}
                maxLength={3}
                onChange={(e) =>
                  updateOffer({ currency: e.target.value.toUpperCase() })
                }
              />
            </label>
            <label>
              Availability
              <select
                className={box}
                value={offer.availability}
                onChange={(e) => updateOffer({ availability: e.target.value })}
              >
                <option value="">Unknown</option>
                {AVAILABILITY.map((a) => (
                  <option key={a} value={a}>
                    {a.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="accent-emerald-300 size-4"
              disabled={!validateOffer(product, offer)}
              checked={!!offer.approvedAt}
              onChange={(e) =>
                updateOffer({
                  approvedAt: e.target.checked
                    ? new Date().toISOString()
                    : undefined,
                })
              }
            />
            I checked this offer and approve it
          </label>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 border-t border-white/10 pt-4">
        <button
          className="rounded-lg px-4 py-2 font-semibold text-black bg-amber-300 disabled:opacity-40 cursor-pointer"
          disabled={!count}
          onClick={() => download(!!data.catalog)}
        >
          {data.catalog ? "Download revised ZIP" : "Download approved edits"}
        </button>
        {data.catalog && (
          <button
            className={button}
            disabled={!count}
            onClick={() => download(false)}
          >
            Download revised JSON
          </button>
        )}
        {index + 1 < tasks.length && (
          <button className={button} onClick={() => setIndex(index + 1)}>
            Next product →
          </button>
        )}
      </div>
      <p className="text-sm text-zinc-400">
        {data === sampleReport
          ? "Sample changes are for preview only."
          : data.catalog
            ? "Downloads keep the original catalog and apply approved edits only. Reimport the revised JSON to audit again."
            : "Use the WooCommerce classic editor’s Review approved edits panel with a fresh report from add-on 0.2.0. Older reports, native product fields and variation-specific edits require manual review."}
      </p>
      {error && (
        <p role="alert" className="text-amber-200">
          {error}
        </p>
      )}
    </section>
  );
}
