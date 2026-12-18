import {storeCatalog} from "./store-catalog";
import { GUIDE_PATH, layerZero } from "./layer-zero";
import { zipSync, strToU8 } from "fflate";
import {
  packageSchema,
  PACKAGE_VERSION,
  MANIFEST_PATH,
  type ContextPackage,
} from "./context-package";
import type { scan } from "./entry-scan";
import { emptyCommerce, missing, type Commerce, type Product } from "./commerce";

export type Results = Awaited<ReturnType<typeof scan>>;
export function draft(page: Results["pages"][number]) {
  const sentences = page.body.split(/(?<=[.!?。！？])\s+/);
  const quote = (sentences.find((s) => s.length > 40) || page.body).slice(
    0,
    240,
  );
  const product = page.product;
  const keywords = Array.from(
    new Set((product ? [product.name, product.brand ?? ""].join(" ") : page.title).split(/\s+/).filter((w) => /\p{L}|\p{N}/u.test(w))),
  )
    .slice(0, 6)
    .join(" → ");
  return {
    ...page,
    commerce: product ? emptyCommerce(product) : (null as Commerce | null),
    /** Bumped when an AI suggestion replaces fields, so open forms reload them. */
    rev: 0,
    selected: true,
    quote,
    rights: "own" as "own" | "public_domain" | "copyrighted",
    layers: [
      keywords,
      page.description || quote,
      page.links.join("\n") ||
        "Source collection: " + new URL(page.url).hostname,
      [
        page.description || sentences[0],
        sentences.length > 1 ? sentences.at(-1) : "",
      ]
        .join(" ")
        .trim()
        .slice(0, 800),
      "Source: " +
        page.url +
        (product ? productNote(product) : "") +
        "\nPrepared from public HTML using title, metadata, excerpts and page links." +
        (page.truncated
          ? " Only the first 24,000 characters were analyzed."
          : ""),
    ],
  };
}
export type Draft = ReturnType<typeof draft>;

/** Price and stock as the page stated them, dated. */
export function productNote(p: Product) {
  const parts = [
    p.price !== undefined ? "Price " + p.price + " " + p.currency : "",
    p.availability ? "availability " + p.availability.replace(/_/g, " ") : "",
  ].filter(Boolean);
  return parts.length ? "\n" + parts.join(", ") + " (as listed " + (p.checked_at ?? "").slice(0, 10) + ")." : "";
}

/** Drops empty optional parts so the package carries only what the owner filled in. */
function cleanCommerce(c: Commerce): Commerce {
  const out: Commerce = {
    kind: "product",
    product: c.product,
    suits: c.suits,
    solves: c.solves,
    level: c.level,
    avoid_if: c.avoid_if,
  };
  const works = (c.works_with ?? []).filter((w) => w.name.trim());
  const cheaper = (c.cheaper_options ?? []).filter((w) => w.name.trim() && w.when.trim());
  if (works.length) out.works_with = works;
  if (cheaper.length) out.cheaper_options = cheaper;
  if (c.plan?.trim()) out.plan = c.plan.trim();
  if (c.sponsored) out.sponsored = { label: "Sponsored", sponsor: c.sponsored.sponsor.trim() };
  return out;
}
export async function buildPackage(rows: Draft[], name: string, store = false) {
  const selected = rows.filter((row) => row.selected);
  if (!selected.length) throw Error("Select at least one page.");
  const items = await Promise.all(
    selected.map(async (row) => {
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(row.url),
      );
      const id =
        "page-" +
        Array.from(new Uint8Array(digest).slice(0, 12), (n) =>
          n.toString(16).padStart(2, "0"),
        ).join("");
      if (!row.quote.trim() || !row.body.includes(row.quote.trim()))
        throw Error("Check the exact quote for " + row.title);
      if (row.layers.some((t) => !t.trim()) || !row.title.trim())
        throw Error("Complete the title and all five layers for " + row.url);
      const commerce = store && row.commerce ? cleanCommerce(row.commerce) : null;
      if (commerce && missing(commerce).length)
        throw Error("Add " + missing(commerce).join(", ") + " for " + row.title);
      return {
        id,
        source_url: row.url,
        ...(commerce ? { commerce } : {}),
        content: {
          title: row.title.trim(),
          language: row.language,
          status: "published",
          rights: row.rights,
          chunks: row.layers.map((text, i) => ({
            layer: i + 1,
            type: i === 4 ? "meta" : "idea",
            text,
            ...(i === 1 ? { source_quote: row.quote.trim() } : {}),
          })),
        },
      };
    }),
  );
  return packageSchema.parse({
    manifest: {
      protocol: "contextube",
      version: PACKAGE_VERSION,
      website: new URL(items[0].source_url).origin + "/",
      title: name,
      updated_at: new Date().toISOString(),
      index: "/context/index.json",
      ...(store ? { category: "store" as const } : {}),
    },
    index: {
      items: items.map(({ id, source_url, content }) => ({
        id,
        source_url,
        title: content.title,
        path: "/context/items/" + id + ".json",
      })),
    },
    items,
  });
}
export function archive(pkg: ContextPackage) {
  const files: Record<string, Uint8Array> = {};
  function add(path: string, data: unknown) {
    files[path.slice(1)] = strToU8(JSON.stringify(data, null, 2));
  }
  add(MANIFEST_PATH, pkg.manifest);
  add(pkg.manifest.index, pkg.index);
  add(GUIDE_PATH, layerZero(pkg.manifest.category === "store" ? "store" : "publication"));
  if(pkg.manifest.category==="store"){
    for(const mode of ["stock","order"] as const)
      files["context/catalog/"+mode+".json"]=strToU8(JSON.stringify(storeCatalog(pkg,mode)));
  }
  for (const item of pkg.items) {
    add("/context/items/" + item.id + ".json", item);
    for (let layer = 1; layer <= 5; layer++) {
      const chunks = item.content.chunks.filter(c => c.layer === layer);
      add("/context/layers/" + item.id + "/" + layer + ".json", {
        source: item.source_url, layer, chunks,
        ...(item.commerce?.sponsored ? { sponsored: item.commerce.sponsored } : {}),
      });
    }
    if (item.commerce) add("/context/offers/" + item.id + ".json", item.commerce);
  }
  return zipSync(files);
}
