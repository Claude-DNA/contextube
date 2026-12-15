import { zipSync, strToU8 } from "fflate";
import {
  packageSchema,
  PACKAGE_VERSION,
  MANIFEST_PATH,
  type ContextPackage,
} from "./context-package";
import type { scan } from "./entry-scan";

export type Results = Awaited<ReturnType<typeof scan>>;
export function draft(page: Results["pages"][number]) {
  const sentences = page.body.split(/(?<=[.!?。！？])\s+/);
  const quote = (sentences.find((s) => s.length > 40) || page.body).slice(
    0,
    240,
  );
  const keywords = Array.from(new Set(page.title.split(/\s+/)))
    .slice(0, 6)
    .join(" → ");
  return {
    ...page,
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
        "\nPrepared from public HTML using title, metadata, excerpts and page links." +
        (page.truncated
          ? " Only the first 24,000 characters were analyzed."
          : ""),
    ],
  };
}
export type Draft = ReturnType<typeof draft>;
export async function buildPackage(rows: Draft[], name: string) {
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
      return {
        id,
        source_url: row.url,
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
  for (const item of pkg.items)
    add("/context/items/" + item.id + ".json", item);
  return zipSync(files);
}
