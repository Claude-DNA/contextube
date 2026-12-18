import { z } from "zod";

/**
 * Contextube Commerce: optional product context that lets an AI assistant judge
 * when a product is the right choice for the person it is helping.
 * Spec: https://claude.ai/artifact/Fsu7CZc7fPTEFbm3LmQ62C
 */

/** How each of the five layers reads for a product (store mode). */
export const STORE_LAYERS = [
  { n: 1, name: "Associations", hint: "Lifestyle, aspiration, the feel of owning it" },
  { n: 2, name: "Evidence", hint: "Specs, materials, performance and verified claims, backed by the exact quote" },
  { n: 3, name: "Connections", hint: "What it works with, accessories, alternatives and competing solutions" },
  { n: 4, name: "Synthesis", hint: "Who it suits, use cases, strengths and limits" },
  { n: 5, name: "Source", hint: "Original page, manual, warranty, price and stock notes" },
] as const;

export const LEVELS = ["beginner", "intermediate", "professional", "any"] as const;
export const AVAILABILITY = ["in_stock", "out_of_stock", "preorder", "backorder", "discontinued"] as const;
export type Level = (typeof LEVELS)[number];
export type Availability = (typeof AVAILABILITY)[number];

export interface Product {
  name: string;
  brand?: string;
  sku?: string;
  price?: number;
  currency?: string;
  availability?: Availability;
  checked_at?: string;
}
export interface Commerce {
  kind: "product";
  product: Product;
  suits: string[];
  solves: string[];
  level: Level;
  works_with?: { name: string; url?: string }[];
  cheaper_options?: { name: string; when: string; url?: string }[];
  avoid_if: string[];
  plan?: string;
  sponsored?: { label: "Sponsored"; sponsor: string };
}

const text = z.string().trim().min(1).max(300);
const link = z
  .string()
  .url()
  .refine((v) => {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password && !u.hash;
  }, "Expected HTTPS URL without credentials or fragment");

export const productSchema = z
  .object({
    name: text,
    brand: text.optional(),
    sku: z.string().trim().min(1).max(100).optional(),
    price: z.number().nonnegative().max(1e9).optional(),
    currency: z.string().regex(/^[A-Z]{3}$/, "Use a three-letter currency code").optional(),
    availability: z.enum(AVAILABILITY).optional(),
    checked_at: z.string().datetime({ offset: true }).optional(),
  })
  .strict()
  .refine((p) => (p.price === undefined) === (p.currency === undefined), "Price and currency go together")
  .refine(
    (p) => (p.price === undefined && p.availability === undefined) || !!p.checked_at,
    "Price and stock need the date they were checked",
  );

export const commerceSchema = z
  .object({
    kind: z.literal("product"),
    product: productSchema,
    suits: z.array(text).min(1, "Say who the product suits").max(12),
    solves: z.array(text).min(1, "Say which need or problem it solves").max(12),
    level: z.enum(LEVELS),
    works_with: z.array(z.object({ name: text, url: link.optional() }).strict()).max(12).optional(),
    cheaper_options: z.array(z.object({ name: text, when: text, url: link.optional() }).strict()).max(6).optional(),
    avoid_if: z.array(text).min(1, "Say when the product is a poor choice").max(12),
    plan: z.string().trim().min(1).max(500).optional(),
    // Paid placement is allowed only when labelled in the data assistants receive.
    sponsored: z.object({ label: z.literal("Sponsored"), sponsor: text }).strict().optional(),
  })
  .strict();

export const SITE_CATEGORIES = ["store", "knowledge", "publishing", "services", "travel", "local"] as const;

// ---------- Detection from a page's own structured data ----------

const availabilityFrom = (v: unknown): Availability | undefined => {
  const s = String(v ?? "").toLowerCase().replace(/^https?:\/\/schema\.org\//, "").replace(/[\s_-]/g, "");
  if (/^(instock|limitedavailability)$/.test(s)) return "in_stock";
  if (/^(outofstock|soldout)$/.test(s)) return "out_of_stock";
  if (/^(preorder|presale)$/.test(s)) return "preorder";
  if (/^backorder$/.test(s)) return "backorder";
  if (/^discontinued$/.test(s)) return "discontinued";
  return undefined;
};
const priceFrom = (v: unknown) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n >= 0 && String(v ?? "").trim() !== "" ? Math.round(n * 100) / 100 : undefined;
};
const clip = (v: unknown, n = 300) => {
  const s = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
  return s ? s.slice(0, n) : undefined;
};
const types = (o: Record<string, unknown>) => ([] as unknown[]).concat(o["@type"] ?? []).map(String);

/** Finds the first schema.org Product in JSON-LD blocks, including @graph arrays and nested values. */
function ldProduct(blocks: string[]) {
  const seen: unknown[] = [];
  for (const raw of blocks) {
    try {
      seen.push(JSON.parse(raw));
    } catch {
      /* Ignore malformed JSON-LD. */
    }
  }
  let budget = 2000;
  while (seen.length && budget--) {
    const node = seen.shift();
    if (Array.isArray(node)) {
      seen.push(...node);
      continue;
    }
    if (!node || typeof node !== "object") continue;
    const o = node as Record<string, unknown>;
    if (types(o).some((t) => /^(Product|ProductGroup|IndividualProduct|ProductModel)$/.test(t))) return o;
    for (const v of Object.values(o)) if (v && typeof v === "object") seen.push(v);
  }
  return null;
}

export interface PageSignals {
  ld: string[];
  meta: Record<string, string>;
  micro: Record<string, string>;
}

/** Product facts a page states about itself, or null when it is not a product page. */
export function productFrom(s: PageSignals, fallbackName: string, now = new Date()): Product | null {
  const o = ldProduct(s.ld);
  const ogType = (s.meta["og:type"] ?? "").toLowerCase();
  const metaPrice = s.meta["product:price:amount"] ?? s.meta["og:price:amount"];
  const isProduct = !!o || /^product/.test(ogType) || metaPrice !== undefined || s.micro.price !== undefined;
  if (!isProduct) return null;
  const offer = (() => {
    const raw = o?.offers;
    const list = ([] as unknown[]).concat(raw ?? []).filter((x) => x && typeof x === "object") as Record<string, unknown>[];
    return list[0];
  })();
  const brand = o?.brand && typeof o.brand === "object" ? (o.brand as Record<string, unknown>).name : o?.brand;
  const price =
    priceFrom(offer?.price ?? offer?.lowPrice) ?? priceFrom(metaPrice) ?? priceFrom(s.micro.price);
  const currency = clip(
    offer?.priceCurrency ?? s.meta["product:price:currency"] ?? s.meta["og:price:currency"] ?? s.micro.priceCurrency,
    3,
  )?.toUpperCase();
  // A channel label or the first offer in a variant group cannot establish stock.
  const signals = [offer?.availability, s.meta["product:availability"], s.meta["og:availability"], s.micro.availability]
    .filter(v => v != null && v !== "").map(availabilityFrom);
  const grouped = (Array.isArray(o?.offers) && o.offers.length > 1) ||
    (o && types(o).includes("ProductGroup")) || (offer && types(offer).includes("AggregateOffer"));
  const availability = !grouped && new Set(signals).size === 1 ? signals[0] : undefined;
  const product: Product = {
    name: clip(o?.name) ?? clip(s.meta["og:title"]) ?? clip(s.micro.name) ?? fallbackName.slice(0, 300),
  };
  const b = clip(brand) ?? clip(s.meta["product:brand"]) ?? clip(s.micro.brand);
  if (b) product.brand = b;
  const sku = clip(o?.sku ?? s.micro.sku, 100);
  if (sku) product.sku = sku;
  if (price !== undefined && currency && /^[A-Z]{3}$/.test(currency)) {
    product.price = price;
    product.currency = currency;
  }
  if (availability) product.availability = availability;
  if (product.price !== undefined || product.availability) product.checked_at = now.toISOString();
  return product;
}

/** A blank product context, prefilled with what the page states. The owner or AI fills the rest. */
export function emptyCommerce(product: Product): Commerce {
  return { kind: "product", product, suits: [], solves: [], level: "any", avoid_if: [] };
}

/** Lists one entry per line in the review form. */
export const lines = (v: string) =>
  v
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 12);

/** Fields still missing before a product can be exported. */
export function missing(c: Commerce) {
  const out: string[] = [];
  if (!c.product.name.trim()) out.push("product name");
  if (!c.suits.length) out.push("who it suits");
  if (!c.solves.length) out.push("what it solves");
  if (!c.avoid_if.length) out.push("when to avoid it");
  if (c.sponsored && !c.sponsored.sponsor.trim()) out.push("sponsor name");
  return out;
}

/**
 * Reads an AI suggestion for the product fields. Keeps the owner's product facts and sponsorship;
 * takes only well-formed lists, so a malformed reply changes nothing it cannot express.
 */
export function fromSuggestion(input: unknown, base: Commerce): Commerce | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  const str = (v: unknown, n = 300) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : "");
  const list = (v: unknown) =>
    Array.isArray(v) ? v.map((x) => str(x)).filter(Boolean).slice(0, 12) : [];
  const named = (v: unknown, n: number) =>
    Array.isArray(v)
      ? v
          .map((x) => (typeof x === "string" ? { name: str(x) } : x && typeof x === "object" ? (x as Record<string, unknown>) : null))
          .filter((x): x is Record<string, unknown> => !!x && !!str(x.name))
          .slice(0, n)
      : [];
  const out: Commerce = {
    ...base,
    suits: list(o.suits),
    solves: list(o.solves),
    avoid_if: list(o.avoid_if),
    level: (LEVELS as readonly string[]).includes(String(o.level)) ? (o.level as Level) : base.level,
  };
  if (!out.suits.length || !out.solves.length || !out.avoid_if.length) return null;
  const works = named(o.works_with, 12).map((w) => ({ name: str(w.name) }));
  const cheaper = named(o.cheaper_options, 6)
    .map((c) => ({ name: str(c.name), when: str(c.when) }))
    .filter((c) => c.when);
  out.works_with = works.length ? works : base.works_with;
  out.cheaper_options = cheaper.length ? cheaper : base.cheaper_options;
  const plan = str(o.plan, 500);
  if (plan) out.plan = plan;
  return out;
}
