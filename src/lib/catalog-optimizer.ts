import { AVAILABILITY, type Product } from "./commerce";
import { packageSchema, type ContextPackage } from "./context-package";
import { productNote } from "./entry-package";
import { type Analysis, type Check, sampleReport } from "./merchant-analytics";

export type Field = Check["field"];
export type Task = {
  id: string;
  name: string;
  fields: Field[];
  missing: number;
  source: string;
  product?: Product;
};
export type Edit = { value: string; approved: boolean };
export type Changes = Partial<Record<Field, Edit>>;
export type Drafts = Record<string, { source: string; edits: Changes }>;
export const sampleSources: Record<string, string> = {
  "301":
    "Canvas notebook · Ink blue\nDelivery within Canada takes 3–5 business days.\nReturns are accepted within 30 days for unused notebooks in their original packaging.\nThe binding has a one-year warranty against manufacturing defects.",
  "302":
    "Canvas notebook · Moss\nPreorders ship in two weeks.\nUnused notebooks may be returned within 14 days of delivery.",
  "303": "Graphite pencil · HB\nNot suitable for permanent outdoor markings.",
};
export function tasksFor(data: Analysis) {
  const groups = new Map<string, Task>();
  const catalog = new Map(data.catalog?.items.map((item) => [item.id, item]));
  for (const c of data.checks) {
    if (!c.missing) continue;
    let task = groups.get(c.id);
    if (!task) {
      const item = catalog.get(c.id);
      task = {
        id: c.id,
        name: c.name,
        fields: [],
        missing: 0,
        product: item?.commerce?.product,
        source:
          data === sampleReport
            ? (sampleSources[c.id] ?? "")
            : (item?.content.chunks
                .map((c) => c.source_quote)
                .filter(Boolean)
                .join("\n")
                .slice(0, 12000) ?? ""),
      };
      groups.set(c.id, task);
    }
    task.missing += c.missing;
    task.fields.push(c.field);
  }
  return [...groups.values()].sort((a, b) => b.missing - a.missing);
}

// Local extractive classifier. Select a source sentence using cosine similarity
// against labeled examples. Never synthesize or combine merchant policy terms.
const examples = {
  delivery: [
    "delivery shipping regions destinations dispatch time",
    "orders ship within business days",
    "ships free worldwide shipping",
    "preorders arrive within weeks",
  ],
  returns: [
    "returns refunds exchanges return policy",
    "unused items may be returned within days",
    "final sale nonreturnable no refunds",
    "eligible for refund after purchase",
  ],
  warranty: [
    "warranty coverage manufacturing defects",
    "limited guarantee covers repairs",
    "no warranty included",
  ],
  summary: [
    "product summary overview designed for",
    "about this item what it is",
  ],
  description: [
    "product description features made from",
    "crafted with materials construction",
  ],
  specifications: [
    "specifications dimensions weight width height size",
    "materials capacity technical specs measurements",
  ],
  reference: [
    "technical reference manual maintenance care",
    "history background origin instructions",
  ],
  suits: [
    "ideal for beginners professionals suitable for",
    "recommended for users designed for",
  ],
  solves: [
    "use cases helps solve prevents reduces",
    "use this to improve useful for",
  ],
  avoid_if: [
    "not suitable for avoid if",
    "not recommended incompatible limitations unsuitable",
  ],
};
type Narrative = keyof typeof examples;
const words = (s: string) =>
  new Set(
    (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
      (w) =>
        ![
          "the",
          "for",
          "within",
          "this",
          "a",
          "in",
          "of",
          "is",
          "be",
          "are",
          "to",
          "and",
          "no",
          "not",
          "it",
          "after",
          "with",
          "may",
          "from",
          "if",
          "time",
          "days",
          "weeks",
          "product",
          "items",
          "item",
          "business",
        ].includes(w),
    ),
  );
const training = Object.entries(examples).flatMap(([field, lines]) =>
  lines.map((line) => ({ field: field as Narrative, features: words(line) })),
);
export function suggest(
  source: string,
  fields: Field[],
): Partial<Record<Field, string>> {
  const choices: Partial<Record<Field, string>> = {};
  const scores = new Map<Field, number>();
  const lines = source
    .slice(0, 12000)
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const line of lines) {
    const features = words(line);
    if (!features.size || line.length > 500) continue;
    let best = 0,
      match: Narrative | undefined;
    for (const example of training) {
      let shared = 0;
      for (const word of example.features) if (features.has(word)) shared++;
      const score = shared / Math.sqrt(features.size * example.features.size);
      if (score > best) {
        best = score;
        match = example.field;
      }
    }
    if (
      /\b(?:not (?:suitable|recommended|intended|ideal)|avoid|incompatible|unsuitable)\b/i.test(
        line,
      )
    ) {
      match = "avoid_if";
      best = 1;
    } else if (
      /\b(?:suitable for|ideal for|recommended for|intended for)\b/i.test(line)
    ) {
      match = "suits";
      best = 1;
    }
    if (
      match &&
      fields.includes(match) &&
      best >= 0.15 &&
      best > (scores.get(match) ?? 0)
    ) {
      scores.set(match, best);
      choices[match] = line;
    }
  }
  for (const field of ["sku", "brand"] as const) {
    const values = [
      ...new Set(
        lines
          .map((l) =>
            l
              .match(
                field === "sku"
                  ? /^sku\s*[:#]\s*(.+)$/i
                  : /^brand\s*:\s*(.+)$/i,
              )?.[1]
              ?.trim(),
          )
          .filter(Boolean),
      ),
    ];
    if (fields.includes(field) && values.length === 1)
      choices[field] = values[0];
  }
  return choices;
}

export const isOffer = (field: Field) =>
  ["availability", "price", "future", "stale"].includes(field);
export function validText(f: Field, value: string) {
  const limit =
    f === "sku" ? 100 : f === "brand" ? 300 : f === "reference" ? 12000 : 500;
  return (
    !!value.trim() &&
    value.length <= limit &&
    !isOffer(f) &&
    !/[<>\u0000-\u0008]/.test(value)
  );
}
export function approvedRows(tasks: Task[], drafts: Drafts) {
  return tasks.flatMap((t) =>
    t.fields.flatMap((field) => {
      const edit = drafts[t.id]?.edits[field];
      return edit?.approved && validText(field, edit.value)
        ? [{ id: t.id, field, value: edit.value.trim() }]
        : [];
    }),
  );
}

export type Offer = {
  amount: string;
  currency: string;
  availability: string;
  approvedAt?: string;
};
export function offerFor(p: Product): Offer {
  return {
    amount: p.price?.toString() ?? "",
    currency: p.currency ?? "",
    availability: p.availability ?? "",
  };
}
export function validateOffer(p: Product, offer: Offer) {
  const { amount, currency, availability } = offer;
  return (
    (!p.availability || !!availability) &&
    (!availability || AVAILABILITY.some((a) => a === availability)) &&
    (amount !== "" || !!availability) &&
    (amount === ""
      ? !currency && p.price === undefined
      : /^\d+(?:\.\d+)?$/.test(amount) &&
        Number(amount) <= 1e9 &&
        /^[A-Z]{3}$/.test(currency))
  );
}
export function revisedCatalog(
  pkg: ContextPackage,
  tasks: Task[],
  drafts: Drafts,
  offers: Record<string, Offer>,
) {
  const copy = structuredClone(pkg);
  const rows = approvedRows(tasks, drafts);
  const products = new Map(copy.items.map((i) => [i.id, i]));
  let count = 0;
  for (const { id, field, value } of rows) {
    const p = products.get(id)?.commerce?.product;
    if (p && (field === "sku" || field === "brand") && !p[field]) {
      p[field] = value;
      count++;
    }
  }
  for (const task of tasks) {
    const offer = offers[task.id],
      item = products.get(task.id),
      p = item?.commerce?.product;
    if (!offer?.approvedAt || !p || !item || !task.fields.some(isOffer))
      continue;
    if (!validateOffer(p, offer))
      throw Error("Verify price, currency and availability together.");
    const oldNote = productNote(p);
    if (offer.amount !== "") {
      p.price = Number(offer.amount);
      p.currency = offer.currency;
    }
    if (offer.availability)
      p.availability = offer.availability as Product["availability"];
    p.checked_at = offer.approvedAt;
    for (const chunk of item.content.chunks) {
      if (chunk.layer !== 5) continue;
      if (oldNote && chunk.text.includes(oldNote))
        chunk.text = chunk.text.replace(oldNote, productNote(p));
      else if (
        !oldNote &&
        chunk.text.startsWith(
          "Source: " + item.source_url + "\nPrepared from public HTML",
        )
      )
        chunk.text += productNote(p);
    }
    count++;
  }
  if (!count) throw Error("Approve a change before downloading.");
  copy.manifest.updated_at = new Date().toISOString();
  return packageSchema.parse(copy);
}
