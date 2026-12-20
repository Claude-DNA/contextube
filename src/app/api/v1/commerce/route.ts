import { handle, error } from "@/lib/http";
import { storeInput, navigateStore } from "@/lib/commerce-navigator";
export const GET = handle(async (req) => {
  const params = req.nextUrl.searchParams;
  const parsed = storeInput.safeParse({
    ...Object.fromEntries(params),
    ...(params.get("ratings") === "true"
      ? { ratings: true }
      : params.get("ratings") === "false"
        ? { ratings: false }
        : {}),
    ...(params.has("after") ? { after: Number(params.get("after")) } : {}),
    ...(params.has("budget") ? { budget: Number(params.get("budget")) } : {}),
  });
  if (!parsed.success)
    return error(
      400,
      "invalid_input",
      "Check site, profile, mode, query, budget and cursor.",
      parsed.error.issues,
    );
  try {
    const { payload, count } = await navigateStore(parsed.data);
    return new Response(payload, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Context-Tokens": String(count),
        "Access-Control-Expose-Headers": "X-Context-Tokens",
      },
    });
  } catch (e) {
    if (e instanceof RangeError)
      return error(
        422,
        "budget",
        "Increase the response budget or check product length.",
      );
    return error(
      502,
      "catalog_unavailable",
      "Could not read a valid public catalog. Check the store profile and published files.",
    );
  }
});
