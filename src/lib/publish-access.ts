import type { PoolClient } from "pg";

export type Publication = { published_by: string | null; owner: string | null };

/** The writer key is authenticated by the route; a shared writer also needs the recorded owner. */
export function isEditor(writer: string): boolean {
  const editors = (process.env.PUBLISH_EDITORS ?? "andrei,navigator,claude").split(",").map((s) => s.trim()).filter(Boolean);
  return Boolean(writer) && editors.includes(writer);
}

export function canModifyPublication(row: Publication, writer: string, owner?: string): boolean {
  if (isEditor(writer)) return true;
  return Boolean(writer) && row.published_by === writer && row.owner === (owner ?? null);
}

/**
 * Serialize all writes to a slug, including its initial creation when SELECT FOR UPDATE finds no row.
 * This lock is transaction-scoped and released on commit/rollback. Namespaces separate works, clouds and author flows.
 */
export async function lockPublication(db: PoolClient, kind: "content" | "cloud" | "flow", slug: string) {
  await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`contextube:${kind}:${slug}`]);
}
