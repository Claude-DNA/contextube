"use client";
import { useState } from "react";
import {
  AVAILABILITY,
  LEVELS,
  lines,
  missing,
  type Commerce,
  type Product,
} from "@/lib/commerce";

const input =
  "block w-full mt-1 rounded border border-gray-700 bg-gray-900 p-2";
const hint = "block text-xs text-gray-400";

/** A list edited one entry per line; keeps the typed text so new lines can be started. */
function Lines({
  label,
  help,
  value,
  onChange,
  required,
}: {
  label: string;
  help: string;
  value: string[];
  onChange: (v: string[]) => void;
  required?: boolean;
}) {
  // Keeps the typed text; the form is remounted (new key) when an AI suggestion replaces the values.
  const [text, setText] = useState(value.join("\n"));
  return (
    <label className="block">
      {label}
      {required && <span className="text-amber-300"> *</span>}
      <span className={hint}>{help}</span>
      <textarea
        rows={3}
        className={input}
        maxLength={4000}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(lines(e.target.value));
        }}
      />
    </label>
  );
}

const pairs = (v: string) =>
  lines(v).map((l) => l.split("|").map((p) => p.trim()));
const withUrl = (url?: string) => (url && /^https:\/\//.test(url) ? { url } : {});

export function ProductContext({
  value,
  onChange,
}: {
  value: Commerce;
  onChange: (c: Commerce) => void;
}) {
  const p = value.product;
  const set = (patch: Partial<Commerce>) => onChange({ ...value, ...patch });
  const setProduct = (patch: Partial<Product>, dated = false) =>
    set({
      product: {
        ...p,
        ...patch,
        ...(dated ? { checked_at: new Date().toISOString() } : {}),
      },
    });
  const todo = missing(value);
  return (
    <fieldset className="space-y-3 rounded-lg border border-amber-300/40 p-3">
      <legend className="px-1 text-amber-300">
        Product context for AI shopping assistants
      </legend>
      <p className="text-sm text-gray-400">
        Tell assistants when this product is the right choice, and when it is
        not. Honest limits make recommendations trustworthy.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block sm:col-span-2">
          Product name
          <input
            className={input}
            maxLength={300}
            value={p.name}
            onChange={(e) => setProduct({ name: e.target.value })}
          />
        </label>
        <label className="block">
          Brand
          <input
            className={input}
            maxLength={300}
            value={p.brand ?? ""}
            onChange={(e) =>
              setProduct({ brand: e.target.value || undefined })
            }
          />
        </label>
        <label className="block">
          Price
          <input
            className={input}
            inputMode="decimal"
            value={p.price ?? ""}
            onChange={(e) => {
              const n = Number(e.target.value);
              setProduct(
                {
                  price:
                    e.target.value.trim() && Number.isFinite(n) && n >= 0
                      ? n
                      : undefined,
                },
                true,
              );
            }}
          />
        </label>
        <label className="block">
          Currency
          <input
            className={input}
            maxLength={3}
            placeholder="USD"
            value={p.currency ?? ""}
            onChange={(e) =>
              setProduct(
                { currency: e.target.value.toUpperCase() || undefined },
                true,
              )
            }
          />
        </label>
        <label className="block">
          Availability
          <select
            className={input}
            value={p.availability ?? ""}
            onChange={(e) =>
              setProduct(
                {
                  availability:
                    (e.target.value as Product["availability"]) || undefined,
                },
                true,
              )
            }
          >
            <option value="">Not stated</option>
            {AVAILABILITY.map((a) => (
              <option key={a} value={a}>
                {a.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </label>
      </div>
      {p.checked_at && (
        <p className={hint}>
          Price and stock as listed on {p.checked_at.slice(0, 10)}. Assistants
          treat them as last known and send shoppers to this page to confirm.
        </p>
      )}
      <Lines
        label="Who it suits"
        help="One per line, such as: makers returning to leatherwork"
        value={value.suits}
        onChange={(suits) => set({ suits })}
        required
      />
      <Lines
        label="What it solves"
        help="Needs or problems it answers, one per line"
        value={value.solves}
        onChange={(solves) => set({ solves })}
        required
      />
      <label className="block">
        Skill level
        <select
          className={input}
          value={value.level}
          onChange={(e) => set({ level: e.target.value as Commerce["level"] })}
        >
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {l === "any" ? "Any level" : l[0].toUpperCase() + l.slice(1)}
            </option>
          ))}
        </select>
      </label>
      <Lines
        label="When to avoid it"
        help="When this is a poor choice, one per line"
        value={value.avoid_if}
        onChange={(avoid_if) => set({ avoid_if })}
        required
      />
      <Lines
        label="Works with"
        help="Products it pairs with, one per line: Name | optional link on this site"
        value={(value.works_with ?? []).map((w) =>
          [w.name, w.url].filter(Boolean).join(" | "),
        )}
        onChange={(v) =>
          set({
            works_with: pairs(v.join("\n")).map(([name, url]) => ({
              name,
              ...withUrl(url),
            })),
          })
        }
      />
      <Lines
        label="Cheaper options"
        help="One per line: Name | when it is enough | optional link"
        value={(value.cheaper_options ?? []).map((c) =>
          [c.name, c.when, c.url].filter(Boolean).join(" | "),
        )}
        onChange={(v) =>
          set({
            cheaper_options: pairs(v.join("\n")).map(([name, when, url]) => ({
              name,
              when: when ?? "",
              ...withUrl(url),
            })),
          })
        }
      />
      <label className="block">
        Place in a larger purchase
        <span className={hint}>
          Such as: buy after the starter knife set, before an edge beveler
        </span>
        <textarea
          rows={2}
          className={input}
          maxLength={500}
          value={value.plan ?? ""}
          onChange={(e) => set({ plan: e.target.value || undefined })}
        />
      </label>
      <label className="flex gap-2 items-start">
        <input
          type="checkbox"
          checked={!!value.sponsored}
          onChange={(e) =>
            set({
              sponsored: e.target.checked
                ? { label: "Sponsored", sponsor: "" }
                : undefined,
            })
          }
        />
        <span>
          Paid placement or partner deal
          <span className={hint}>
            Assistants receive this product marked &quot;Sponsored&quot; with
            the sponsor&apos;s name.
          </span>
        </span>
      </label>
      {value.sponsored && (
        <label className="block">
          Sponsor
          <input
            className={input}
            maxLength={300}
            value={value.sponsored.sponsor}
            onChange={(e) =>
              set({ sponsored: { label: "Sponsored", sponsor: e.target.value } })
            }
          />
        </label>
      )}
      {todo.length > 0 && (
        <p className="text-sm text-amber-300">Still needed: {todo.join(", ")}.</p>
      )}
    </fieldset>
  );
}
