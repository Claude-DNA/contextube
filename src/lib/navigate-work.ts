import { guidance, type Guidance } from "./evidence";
import { adaptivePages, revision } from "./adaptive";
import { z } from "zod";
import { getContent, getAllChunks } from "./content";
import { intentions } from "./layer-zero";
import { navigatorFor } from "./navigator";

export const navigationInput = z.object({
  id: z.string().trim().min(1).max(160),
  q: z.string().trim().min(1).max(500),
  budget: z.number().int().min(128).max(4096).default(1024),
  cursor: z
    .string()
    .regex(/^(?:start|[1-4]\.[a-zA-Z0-9_-]{16})$/)
    .optional(),
  strategy: z.enum(["standard", "evidence"]).default("standard"),
  intent: z.enum(intentions).default("auto"),
});
export async function navigateWork({
  id,
  q,
  budget,
  intent,
  strategy,
  cursor,
}: z.infer<typeof navigationInput>): Promise<
  | null
  | { error: string; stale?: boolean }
  | {
      guidance?: Guidance;
      payload: string;
      ids: string[];
      input: number;
      intent: string;
      spent?: number;
      next: string | null;
    }
> {
  const work = await getContent(id);
  if (!work) return null;
  const oversized = {
    error: "Work too large for Navigator. Request individual layers.",
  };
  if (work.total_tokens > 300000) return oversized;
  const chunks = await getAllChunks(work.id);
  if (
    chunks.reduce(
      (n, c) =>
        n +
        c.text.length +
        (c.extract?.length ?? 0) +
        (c.source_quote?.length ?? 0),
      0,
    ) > 1500000
  )
    return oversized;
  const body =
    work.rights === "copyrighted"
      ? ""
      : chunks
          .filter((c) => c.layer === 5 && c.chunk_type === "narrative")
          .map((c) => c.text)
          .join("\n\n");
  const notes = chunks.filter((c) => c.chunk_type !== "narrative");
  const run = navigatorFor(body, notes);
  if (!cursor && strategy === "standard")
    return { ...run(q, budget, intent), spent: undefined, next: null };
  const pages = adaptivePages(
    run,
    revision(work.id, body, notes),
    q,
    budget,
    intent,
    strategy,
  );
  const page = pages.find((p) => p.cursor === (cursor ?? "start"));
  if (page)
    return strategy === "evidence"
      ? {
          ...page,
          guidance: guidance(
            q,
            page.passages,
            page.ids,
            page.next,
            page.intent,
          ),
        }
      : page;
  return {
    error: "Cursor expired or mismatched. Restart with cursor=start.",
    stale: true,
  };
}
