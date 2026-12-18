import { navigationInput, navigateWork } from "@/lib/navigate-work";
import { handle, error } from "@/lib/http";
export const GET = handle(async (req) => {
  const params = req.nextUrl.searchParams;
  const parsed = navigationInput.safeParse({
    ...Object.fromEntries(params),
    ...(params.has("budget") ? { budget: Number(params.get("budget")) } : {}),
  });
  if (!parsed.success)
    return error(
      400,
      "invalid_input",
      "Supply id, q, a budget of 128–4096 and a supported intent.",
      parsed.error.issues,
    );
  const r = await navigateWork(parsed.data);
  if (!r) return error(404, "not_found", "Published work not found.");
  if ("error" in r)
    return r.stale
      ? error(409, "invalid_cursor", r.error)
      : error(422, "too_large", r.error);
  return new Response(r.payload, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Context-Tokens": String(r.input),
      "X-Context-Intent": r.intent,
      "X-Context-Matches": String(r.ids.length),
      ...(r.spent !== undefined
        ? {
            "X-Context-Spent": String(r.spent),
            "X-Context-Remaining": String(parsed.data.budget - r.spent),
          }
        : {}),
      ...(r.guidance ? { "X-Context-Guidance": r.guidance } : {}),
      ...(r.next ? { "X-Context-Next": r.next } : {}),
      "Access-Control-Expose-Headers":
        "X-Context-Tokens, X-Context-Intent, X-Context-Matches, X-Context-Next, X-Context-Guidance, X-Context-Spent, X-Context-Remaining",
    },
  });
});
