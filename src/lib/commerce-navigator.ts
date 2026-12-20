import { bindReceipt, storeOrigin } from "./store-feedback";
import { z } from "zod";
import robotsParser from "robots-parser";
import { pinnedReader } from "./entry-scan";
import { inventoryMode } from "./store-catalog";
import { AVAILABILITY, commerceSchema } from "./commerce";
import { tokens } from "./navigator";

export const storeInput = z
  .object({
    site: z.union([storeOrigin, z.literal("demo")]),
    ratings: z.boolean().optional(),
    profile: z.enum(["store", "woocommerce"]).default("store"),
    mode: z.enum(["stock", "order"]).default("stock"),
    q: z
      .string()
      .trim()
      .max(120)
      .refine((q) => Buffer.byteLength(q) <= 180 && q.split(/\s+/).length <= 12)
      .default(""),
    budget: z.number().int().min(256).max(4096).default(512),
    after: z
      .number()
      .int()
      .nonnegative()
      .max(Number.MAX_SAFE_INTEGER)
      .default(0),
  })
  .strict();
type Input = z.infer<typeof storeInput>;
const label = z.string().trim().min(1).max(300);
const stamp = z.string().datetime({ offset: true });
const snapshot = z.object({
  mode: z.enum(["stock", "order"]),
  items: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,119}$/),
        name: label,
        sku: label.optional(),
        brand: label.optional(),
        availability: z.enum(AVAILABILITY),
        checked_at: stamp,
        sponsored: commerceSchema.shape.sponsored,
      }),
    )
    .max(1000),
});
const integer = z.number().int().positive().safe();
const live = z.object({
  receipt: z.unknown().optional(),
  checked_at: stamp,
  next: integer.nullable(),
  items: z
    .array(
      z.object({
        id: integer,
        name: label,
        sku: label.optional(),
        options: z
          .union([z.record(z.string(), z.string()), z.tuple([])])
          .optional(),
        stock: z.enum(["S", "O", "M", "T", "P"]),
      }),
    )
    .max(20),
});
const status = {
  S: "in_stock",
  O: "backorder",
  M: "made_to_order",
  T: "incoming",
  P: "preorder",
};
const sample = [
  ["ink-blue", "Canvas notebook · Ink blue", "in_stock"],
  ["moss", "Canvas notebook · Moss", "preorder"],
  ["oat", "Canvas notebook · Oat", "backorder"],
  ["rust", "Canvas notebook · Rust", "out_of_stock"],
  ["pencil", "Graphite pencil · HB", "in_stock"],
  ["paper", "Refill paper · A5", "in_stock"],
].map(([id, name, availability]) => ({
  id,
  name,
  availability,
  sku: id.toUpperCase(),
  checked_at: "2026-12-18T12:00:00Z",
}));

export function catalogPath(input: Input) {
  if (input.profile === "store")
    return "/context/catalog/" + input.mode + ".json";
  return (
    "/wp-json/contextube/v1/catalog?" +
    new URLSearchParams({
      mode: input.mode,
      q: input.q,
      after: String(input.after),
      limit: "20",
    })
  );
}

export function selectCatalog(input: Input, data: unknown) {
  const { site, profile, mode, q, after, budget } = input;
  const items: unknown[] = [];
  const isLive = profile === "woocommerce";
  const layer = isLive
    ? "/wp-json/contextube/v1/layers?ids={id}&layers={n}"
    : "/context/layers/{id}/{n}.json";
  let receipt: string | undefined;
  const encode = (next: number | null) =>
    JSON.stringify({
      source: site === "demo" ? "demo" : isLive ? "live" : "snapshot",
      mode,
      ...(receipt ? { receipt } : {}),
      items,
      next,
      ...(site === "demo"
        ? {}
        : {
            layer,
            ...(!isLive ? { offer: "/context/offers/{id}.json" } : {}),
          }),
    });
  let next: number | null = null;
  const candidates: { item: unknown; before: number; after: number }[] = [];
  if (isLive) {
    const page = live.parse(data);
    if (input.ratings) receipt = bindReceipt(site, page.receipt);
    let prior = after;
    for (const { stock, ...product } of page.items) {
      if (product.id <= prior) throw Error("Invalid product order");
      if ((stock === "S") === (mode === "stock"))
        candidates.push({
          item: {
            ...product,
            availability: status[stock],
            checked_at: page.checked_at,
          },
          before: prior,
          after: product.id,
        });
      prior = product.id;
    }
    if (page.next !== null && (page.next < prior || page.next <= after))
      throw Error("Invalid continuation");
    next = page.next;
  } else {
    const page = snapshot.parse(data);
    if (page.mode !== mode) throw Error("Wrong inventory");
    const terms = q.toLowerCase().split(/\s+/);
    page.items.forEach((p, i) => {
      if (i < after || inventoryMode(p.availability) !== mode) return;
      const text = [p.name, p.brand, p.sku].join(" ").toLowerCase();
      if (terms.every((t) => text.includes(t)))
        candidates.push({ item: p, before: i, after: i + 1 });
    });
  }
  for (const [i, c] of candidates.entries()) {
    items.push(c.item);
    const proposed = i + 1 < candidates.length ? c.after : next;
    if (tokens(encode(proposed)) > budget) {
      items.pop();
      if (!items.length && receipt)
        return selectCatalog({ ...input, ratings: false }, data);
      if (!items.length)
        throw new RangeError(
          "A product exceeds this budget. Increase the budget.",
        );
      next = c.before;
      break;
    }
  }
  const payload = encode(next);
  const count = tokens(payload);
  if (count > budget) throw new RangeError("Increase the budget.");
  return { payload, count };
}

export async function navigateStore(input: Input, reader = pinnedReader) {
  if (input.site === "demo") {
    if (input.profile !== "store") throw Error("Demo uses the store profile");
    return selectCatalog(input, { mode: input.mode, items: sample });
  }
  const origin = new URL(input.site);
  const read = await reader(origin.hostname, AbortSignal.timeout(9000), "json");
  const robots = new URL("/robots.txt", origin);
  const policy = await read(robots, true);
  if (
    ![200, 404, 410].includes(policy.status) ||
    /^(?:[^*\n]*\*){4}/m.test(policy.body)
  )
    throw Error("Policy unavailable");
  const target = new URL(catalogPath(input), origin);
  if (
    robotsParser(robots.href, policy.body).isAllowed(
      target.href,
      "ContextubeEntry",
    ) === false
  )
    throw Error("Disallowed");
  const result = await read(target, false);
  if (result.blocked || result.status !== 200) throw Error("No catalog");
  return selectCatalog(input, JSON.parse(result.body));
}
