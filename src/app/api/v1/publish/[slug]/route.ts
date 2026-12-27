import { revalidatePath } from "next/cache";
import { handle, json, error, authorizeWriter } from "@/lib/http";
import { unpublishContent } from "@/lib/content";

/** Unpublishes a unit. Nothing is hard-deleted; publishing it again restores it. */
export const DELETE = handle(async (req, ctx: { params: Promise<{ slug: string }> }) => {
  const writer = authorizeWriter(req);
  if (!writer) return error(401, "unauthorized", "Send Authorization: Bearer <publish key>.");
  const { slug } = await ctx.params;
  const done = await unpublishContent(slug, writer, req.nextUrl.searchParams.get("owner") ?? undefined);
  if (done === "forbidden") return error(403, "forbidden", "Only the work's publisher can take it down.");
  if (done === "not_found") return error(404, "not_found", `No content with slug "${slug}".`);
  revalidatePath("/");
  revalidatePath(`/content/${slug}`);
  revalidatePath("/llms.txt");
  revalidatePath("/sitemap.xml");
  return json({ unpublished: slug }, { cache: false });
}, { limit: false });
