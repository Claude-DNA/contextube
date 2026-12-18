import { z } from "zod";
import { getContent, getAllChunks } from "./content";
import { intentions } from "./layer-zero";
import { navigatorFor } from "./navigator";

export const navigationInput = z.object({
  id: z.string().trim().min(1).max(160),
  q: z.string().trim().min(1).max(500),
  budget: z.number().int().min(128).max(4096).default(1024),
  intent: z.enum(intentions).default("auto"),
});
export async function navigateWork({
  id,
  q,
  budget,
  intent,
}: z.infer<typeof navigationInput>) {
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
  return navigatorFor(
    body,
    chunks.filter((c) => c.chunk_type !== "narrative"),
  )(q, budget, intent);
}
