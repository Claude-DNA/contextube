import { z } from "zod";
import { packageSchema } from "./context-package";

export const advice = {
  sku: ["SKU", "Set a unique identifier for this item or variation."],
  delivery: [
    "Delivery",
    "Add delivery regions, dispatch time and any exclusions.",
  ],
  returns: [
    "Returns",
    "State the return window, exceptions and who pays shipping.",
  ],
  warranty: [
    "Warranty",
    "Explain coverage, duration and exclusions, or state that no warranty is offered if accurate.",
  ],
  summary: [
    "Explanation",
    "Describe the item and its purpose in the short description.",
  ],
  specifications: [
    "Specifications",
    "Publish relevant dimensions, materials or compatibility as visible attributes.",
  ],
  suits: ["Intended users", "Describe who benefits most from the product."],
  solves: [
    "Use cases",
    "Give a concrete example of a problem this product solves.",
  ],
  avoid_if: [
    "Limitations",
    "Explain when a different product would work better.",
  ],
  description: [
    "Full description",
    "Add verified detail to the long product description.",
  ],
  reference: [
    "Reference notes",
    "Add useful technical details or references when available.",
  ],
  availability: [
    "Availability",
    "Confirm a single availability status. Unknown items stay outside both catalogs.",
  ],
  price: ["Price", "Confirm the current price and currency together."],
  brand: ["Brand", "Add the manufacturer or brand when applicable."],
  stale: ["Offer age", "Recheck price and stock and publish a fresh export."],
  future: [
    "Future check date",
    "Verify the timestamp before publishing this offer.",
  ],
} as const;
type Field = keyof typeof advice;
const count = z.number().int().min(0).max(1_000_000_000);
const score = z
  .object({ sum: count, count })
  .strict()
  .refine((s) => s.sum >= s.count && s.sum <= 5 * s.count);
const metrics = ["relevance", "completeness", "accuracy"] as const;
const ratings = z
  .object({
    reports: count,
    relevance: score,
    completeness: score,
    accuracy: score,
  })
  .strict()
  .refine(
    (r) =>
      metrics.every((k) => r[k].count <= r.reports) &&
      metrics.reduce((n, k) => n + r[k].count, 0) >= r.reports,
  );
const row = z
  .object({
    id: z.string().regex(/^[1-9][0-9]{0,19}$/),
    field: z.enum([
      "sku",
      "delivery",
      "returns",
      "warranty",
      "summary",
      "specifications",
      "suits",
      "solves",
      "avoid_if",
      "description",
      "reference",
    ]),
    reads: count.min(1),
    missing: count,
  })
  .strict()
  .refine((x) => x.missing <= x.reads);
const report = z
  .object({
    format: z.literal("contextube-analytics/1"),
    storeId: z.string().uuid().optional(),
    from: z.iso.date(),
    through: z.iso.date(),
    truncated: z.boolean(),
    ratings: ratings.nullable(),
    fields: z.array(row).max(5000),
  })
  .strict()
  .refine(
    (d) =>
      d.from <= d.through &&
      new Set(d.fields.map((r) => r.id + "-" + r.field)).size ===
        d.fields.length,
  );
export type Check = {
  id: string;
  name: string;
  field: Field;
  reads: number;
  missing: number;
};
export type Analysis = {
  storeId?: string;
  catalog?: import("./context-package").ContextPackage;
  name: string;
  window: string;
  live: boolean;
  truncated: boolean;
  ratings: z.infer<typeof ratings> | null;
  checks: Check[];
};
export function analyze(data: unknown, now = Date.now()): Analysis {
  const parsed = report.safeParse(data);
  if (parsed.success) {
    const r = parsed.data;
    return {
      name: "WooCommerce report",
      window: r.from + " – " + r.through + " UTC",
      live: true,
      storeId: r.storeId,
      truncated: r.truncated,
      ratings: r.ratings,
      checks: r.fields.map((f) => ({ ...f, name: "Product #" + f.id })),
    };
  }
  const pkg = packageSchema.safeParse(data);
  if (!pkg.success || pkg.data.manifest.category !== "store")
    throw Error(
      "Choose an analytics export or an Easy Entry store validation JSON file. Check the format and values.",
    );
  const checks: Check[] = [];
  for (const item of pkg.data.items) {
    if (!item.commerce) continue;
    const p = item.commerce.product;
    const add = (field: Field, missing: boolean) =>
      checks.push({
        field,
        missing: Number(missing),
        reads: 1,
        id: item.id,
        name: p.name + (p.sku ? " · " + p.sku : ""),
      });
    add("sku", !p.sku);
    add("brand", !p.brand);
    add("availability", !p.availability);
    if (p.availability !== "discontinued") add("price", p.price === undefined);
    if (p.checked_at) {
      const age = now - Date.parse(p.checked_at);
      add("stale", age > 7 * 86400000);
      add("future", age < -300000);
    }
  }
  if (!checks.length)
    throw Error(
      "No products in this export. Select products in Easy Entry and enable store mode.",
    );
  return {
    catalog: pkg.data,
    name: pkg.data.manifest.title,
    window: "Exported " + pkg.data.manifest.updated_at.slice(0, 10),
    live: false,
    truncated: false,
    ratings: null,
    checks,
  };
}

export function summarize(checks: Check[]) {
  const products = new Set<string>(),
    affected = new Set<string>();
  const stats = new Map<
    Field,
    { field: Field; reads: number; missing: number; items: Check[] }
  >();
  let reads = 0,
    missing = 0;
  for (const c of checks) {
    products.add(c.id);
    reads += c.reads;
    missing += c.missing;
    const s = stats.get(c.field) ?? {
      field: c.field,
      reads: 0,
      missing: 0,
      items: [] as Check[],
    };
    s.reads += c.reads;
    s.missing += c.missing;
    if (c.missing) {
      s.items.push(c);
      affected.add(c.id);
    }
    stats.set(c.field, s);
  }
  const gaps = [...stats.values()]
    .filter((s) => s.missing)
    .sort((a, b) => b.missing - a.missing || a.field.localeCompare(b.field));
  for (const gap of gaps) gap.items.sort((a, b) => b.missing - a.missing);
  return {
    products: products.size,
    affected: affected.size,
    reads,
    missing,
    gaps,
  };
}
export const sampleReport = analyze({
  format: "contextube-analytics/1",
  from: "2026-11-21",
  through: "2026-12-20",
  truncated: false,
  ratings: {
    reports: 24,
    relevance: { sum: 102, count: 23 },
    completeness: { sum: 63, count: 21 },
    accuracy: { sum: 50, count: 12 },
  },
  fields: [
    { id: "301", field: "delivery", reads: 38, missing: 28 },
    { id: "301", field: "warranty", reads: 38, missing: 6 },
    { id: "301", field: "returns", reads: 38, missing: 14 },
    { id: "302", field: "delivery", reads: 21, missing: 15 },
    { id: "302", field: "warranty", reads: 21, missing: 0 },
    { id: "302", field: "returns", reads: 21, missing: 9 },
    { id: "303", field: "suits", reads: 16, missing: 0 },
    { id: "303", field: "solves", reads: 16, missing: 0 },
    { id: "303", field: "avoid_if", reads: 16, missing: 8 },
    { id: "304", field: "summary", reads: 14, missing: 0 },
    { id: "304", field: "specifications", reads: 14, missing: 0 },
  ],
});
