import { z } from "zod";
import { publishSchema } from "./validate";
import { commerceSchema, SITE_CATEGORIES } from "./commerce";

export const PACKAGE_VERSION = "1.0";
export const MANIFEST_PATH = "/.well-known/contextube.json";

const publicUrl = z.string().url().refine(value => {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password && !u.hash;
  } catch { return false; }
}, "Expected HTTPS URL without credentials or fragment");

const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,119}$/);
const manifestSchema = z.object({
  protocol: z.literal("contextube"),
  version: z.literal(PACKAGE_VERSION),
  website: publicUrl,
  title: z.string().trim().min(1).max(300),
  index: z.literal("/context/index.json"),
  updated_at: z.string().datetime({ offset: true }),
  /** Optional site category. "store" marks a Contextube Commerce package. */
  category: z.enum(SITE_CATEGORIES).optional(),
}).strict();

const indexSchema = z.object({
  items: z.array(z.object({
    id,
    title: z.string().trim().min(1).max(300),
    source_url: publicUrl,
    path: z.string(),
  }).strict()).min(1).max(1000),
}).strict();

const itemSchema = z.object({
  id,
  source_url: publicUrl,
  content: publishSchema,
  /** Optional product context for AI shopping assistants (Contextube Commerce). */
  commerce: commerceSchema.optional(),
}).strict();

export const packageSchema = z.object({
  manifest: manifestSchema,
  index: indexSchema,
  items: z.array(itemSchema).min(1).max(1000),
}).strict().superRefine((pkg, ctx) => {
  const origin = new URL(pkg.manifest.website).origin;
  const entries = new Map<string, z.infer<typeof itemSchema>>();
  const seen = new Set<string>();
  const urls = new Set<string>();
  function issue(path: (string | number)[], message: string) {
    ctx.addIssue({ code: "custom", path, message });
  }
  if (pkg.manifest.website !== origin + "/") {
    issue(["manifest", "website"], "Website must be the canonical HTTPS origin with trailing slash");
  }
  pkg.items.forEach((item, i) => {
    if (entries.has(item.id)) issue(["items", i, "id"], "Duplicate item ID");
    entries.set(item.id, item);
    if (new URL(item.source_url).origin !== origin) issue(["items", i, "source_url"], "Source must be same-origin");
    if (item.content.status !== "published") issue(["items", i, "content", "status"], "Only approved published items belong in a public package");
    const related = [...(item.commerce?.works_with ?? []), ...(item.commerce?.cheaper_options ?? [])];
    related.forEach((r, k) => {
      if (r.url && new URL(r.url).origin !== origin) issue(["items", i, "commerce", "related", k, "url"], "Product links must be same-origin");
    });
    const layers = new Set(item.content.chunks.map(c => c.layer));
    for (let n = 1; n <= 5; n++) {
      if (!layers.has(n)) issue(["items", i, "content", "chunks"], "Missing layer " + n);
    }
  });
  pkg.index.items.forEach((entry, i) => {
    const path = ["index", "items", i];
    if (seen.has(entry.id)) issue([...path, "id"], "Duplicate index ID");
    seen.add(entry.id);
    if (urls.has(entry.source_url)) issue([...path, "source_url"], "Duplicate source URL");
    urls.add(entry.source_url);
    if (new URL(entry.source_url).origin !== origin) issue([...path, "source_url"], "Source must be same-origin");
    if (entry.path !== "/context/items/" + entry.id + ".json") issue([...path, "path"], "Invalid canonical item path");
    const item = entries.get(entry.id);
    if (!item) issue(path, "Missing item file");
    else if (item.source_url !== entry.source_url || item.content.title !== entry.title) issue(path, "Index and item metadata differ");
  });
  for (const key of entries.keys()) {
    if (!seen.has(key)) issue(["items"], "Unindexed item: " + key);
  }
});

export type ContextPackage = z.infer<typeof packageSchema>;

// Local structural validation only. No network access or ownership claims.
export function validateContextPackage(input: unknown) {
  const result = packageSchema.safeParse(input);
  return result.success
    ? { valid: true as const, itemCount: result.data.items.length }
    : { valid: false as const, issues: result.error.issues.map(i => ({ path: i.path.join("."), message: i.message })) };
}
