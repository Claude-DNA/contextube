import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { isEditor, lockPublication, type Publication } from "./publish-access";
import { slugify } from "./slug";

type FlowInput = {
  slug: string;
  name?: string;
  creator?: string;
  cover?: string | null;
};
type Flow = { id: string; slug: string };

/**
 * Reuse an author flow only when ownership is established by its existing publications.
 * Editors retain their explicit flow names. Existing authorized work may keep its old legacy
 * grouping, but cannot rename a mixed/legacy flow. New work gets a stable separate URL on collision.
 * No flow URLs are renamed and no schema changes are needed.
 */
export async function resolvePublicationFlow(
  db: PoolClient, input: FlowInput, writer: string, owner?: string, previousFlowId?: string | null,
): Promise<Flow> {
  const suffix = createHash("sha256").update(JSON.stringify([writer, owner ?? null])).digest("hex").slice(0, 16);
  const base = input.slug;
  const alternative = `${slugify(base).slice(0, 63).replace(/-+$/, "")}-${suffix}`;
  for (const slug of isEditor(writer) ? [base] : [...new Set([base, alternative])]) {
    await lockPublication(db, "flow", slug);
    const existing = (await db.query<Flow>("SELECT id, slug FROM flows WHERE slug = $1 FOR UPDATE", [slug])).rows[0];
    if (!existing) {
      return (await db.query<Flow>(
        "INSERT INTO flows (slug,name,creator_name,cover) VALUES ($1,$2,$3,$4::jsonb) RETURNING id,slug",
        [slug,input.name ?? input.creator ?? base,input.creator ?? null,input.cover ?? null],
      )).rows[0];
    }
    const refs = (await db.query<Publication>(
      `SELECT published_by, owner FROM content_units WHERE flow_id=$1
       UNION ALL SELECT published_by, owner FROM clouds WHERE flow_id=$1`, [existing.id],
    )).rows;
    const own = refs.length > 0 && refs.every(r => r.published_by === writer && r.owner === (owner ?? null));
    if (isEditor(writer) || own) {
      await db.query(
        `UPDATE flows SET name=COALESCE(NULLIF($2,''),name),
         creator_name=COALESCE($3,creator_name), cover=COALESCE($4::jsonb,cover)
         WHERE id=$1`,
        [existing.id,input.name ?? "",input.creator ?? null,input.cover ?? null],
      );
      return existing;
    }
    // Preserve an existing publication's URL/group association, but don't edit someone else's metadata.
    if (existing.id === previousFlowId) return existing;
  }
  // In the extremely unlikely event that both names are already owned by other principals,
  // do not join or rename their flows.
  throw new FlowTakenError(base);
}

export class FlowTakenError extends Error {
  constructor(public slug: string) {
    super(`Author flow "${slug}" is already in use. Choose a different author flow.`);
  }
}
