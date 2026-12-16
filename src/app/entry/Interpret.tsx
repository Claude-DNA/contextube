"use client";
import { useEffect, useRef, useState } from "react";
import { STUDIO_URL } from "@/lib/studio";
import type { Draft } from "@/lib/entry-package";
import { fromSuggestion, type Commerce } from "@/lib/commerce";

export function Interpret({
  row,
  store = false,
  apply,
}: {
  row: Draft;
  /** Store mode: also ask for the product fields (who it suits, when to avoid it, and so on). */
  store?: boolean;
  apply: (patch: Partial<Draft>) => void;
}) {
  const popup = useRef<Window | null>(null);
  const [pending, set] = useState(false);
  const [draft, preview] = useState<{
    layers: string[];
    quote: string;
    commerce?: Commerce;
  }>();
  const [error, setError] = useState("");
  useEffect(() => {
    const origin = new URL(STUDIO_URL).origin;
    function receive(e: MessageEvent) {
      if (!popup.current || e.source !== popup.current || e.origin !== origin)
        return;
      if (e.data?.kind === "wallet-ready")
        popup.current.postMessage(
          {
            kind: "entry-page",
            page: {
              body: row.body,
              title: row.title,
              url: row.url,
              ...(store && row.commerce
                ? { mode: "store", product: row.commerce.product }
                : {}),
            },
          },
          origin,
        );
      if (e.data?.kind === "entry-result") {
        const d = e.data.draft;
        if (
          Array.isArray(d?.layers) &&
          d.layers.length === 5 &&
          d.layers.every(
            (x: unknown) => typeof x === "string" && x.length <= 4000,
          ) &&
          typeof d.quote === "string" &&
          row.body.includes(d.quote)
        ) {
          const commerce =
            store && row.commerce
              ? fromSuggestion(d.commerce, row.commerce)
              : null;
          preview({
            layers: d.layers,
            quote: d.quote,
            ...(commerce ? { commerce } : {}),
          });
        }
        popup.current = null;
        set(false);
      }
    }
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }, [row, store]);
  useEffect(() => {
    if (!pending) return;
    const id = setInterval(() => {
      if (popup.current?.closed) {
        popup.current = null;
        set(false);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [pending]);
  return (
    <div className="space-y-2 rounded-lg border border-amber-300/30 p-3 text-sm">
      <p>
        Open Studio to review the payment source for this page. Only the title,
        URL and extracted text go to Studio
        {store ? ", plus the product facts listed above" : ""}. You choose
        whether to send them to an AI provider.
      </p>
      <button
        className="text-amber-300 underline"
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
          set(!!popup.current);
          setError(
            popup.current ? "" : "Allow pop-ups to open your Studio wallet.",
          );
        }}
      >
        {pending ? "Return to Studio" : "Interpret with AI · CT or my key"}
      </button>
      {error && <p role="alert">{error}</p>}
      {draft && (
        <div className="space-y-2 break-words">
          {draft.layers.map((l, i) => (
            <p key={i}>
              <b>L{i + 1}</b> {l}
            </p>
          ))}
          <blockquote>{draft.quote}</blockquote>
          {draft.commerce && (
            <dl className="space-y-1">
              <dt className="font-semibold">Suits</dt>
              <dd>{draft.commerce.suits.join("; ")}</dd>
              <dt className="font-semibold">Solves</dt>
              <dd>{draft.commerce.solves.join("; ")}</dd>
              <dt className="font-semibold">Level</dt>
              <dd>{draft.commerce.level}</dd>
              <dt className="font-semibold">Avoid if</dt>
              <dd>{draft.commerce.avoid_if.join("; ")}</dd>
              {!!draft.commerce.works_with?.length && (
                <>
                  <dt className="font-semibold">Works with</dt>
                  <dd>
                    {draft.commerce.works_with.map((w) => w.name).join("; ")}
                  </dd>
                </>
              )}
              {!!draft.commerce.cheaper_options?.length && (
                <>
                  <dt className="font-semibold">Cheaper options</dt>
                  <dd>
                    {draft.commerce.cheaper_options
                      .map((c) => c.name + " (" + c.when + ")")
                      .join("; ")}
                  </dd>
                </>
              )}
              {draft.commerce.plan && (
                <>
                  <dt className="font-semibold">In a larger purchase</dt>
                  <dd>{draft.commerce.plan}</dd>
                </>
              )}
            </dl>
          )}
          <button
            className="mr-4 text-amber-300"
            onClick={() => {
              apply(draft);
              preview(undefined);
            }}
          >
            {draft.commerce
              ? "Replace layers and product fields with this draft"
              : "Replace layers with this draft"}
          </button>
          <button onClick={() => preview(undefined)}>Discard suggestion</button>
        </div>
      )}
    </div>
  );
}
