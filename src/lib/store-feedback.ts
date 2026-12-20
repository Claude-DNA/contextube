import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import robotsParser from "robots-parser";
import { pinnedReader } from "./entry-scan";

export const storeOrigin = z
  .string()
  .trim()
  .max(300)
  .regex(/^https:\/\/(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,63}\/?$/i);
const raw = /^\d{10}\.[a-f0-9]{24}\.[a-f0-9]{64}$/;
const score = z.number().int().min(1).max(5).optional();
export const feedbackInput = z
  .object({
    site: storeOrigin,
    receipt: z
      .string()
      .regex(/^\d{10}\.[a-f0-9]{24}\.[a-f0-9]{64}\.[a-f0-9]{32}$/),
    relevance: score,
    completeness: score,
    accuracy: score,
  })
  .strict()
  .refine(
    (v) =>
      [v.relevance, v.completeness, v.accuracy].some((x) => x !== undefined),
    "Choose at least one score.",
  );
type Report = z.infer<typeof feedbackInput>;
const path = "/wp-json/contextube/v1/feedback";

// Bind a plugin-issued capability to its HTTPS origin. Keep it stateless across
// instances. A dedicated deployment secret can override the derived key.
function binding(site: string, receipt: string) {
  const secret =
    process.env.CONTEXTUBE_FEEDBACK_SECRET ||
    process.env.PUBLISH_KEYS ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL;
  if (!secret || secret.length < 32) return null;
  const key = createHmac("sha256", secret)
    .update("contextube/commerce/feedback/v1")
    .digest();
  return createHmac("sha256", key)
    .update(new URL(site).origin + "\n" + receipt)
    .digest("hex")
    .slice(0, 32);
}
export function bindReceipt(site: string, ticket: unknown, now = Date.now()) {
  if (
    typeof ticket !== "string" ||
    !raw.test(ticket) ||
    !storeOrigin.safeParse(site).success
  )
    return;
  const age = Math.floor(now / 1000) - Number(ticket.slice(0, 10));
  if (age < 0 || age > 900) return;
  const tag = binding(site, ticket);
  if (tag) return ticket + "." + tag;
}
function failure(status: number, message: string) {
  return { accepted: false as const, status, message };
}
export async function submitFeedback(
  input: Report,
  reader = pinnedReader,
  now = Date.now(),
) {
  const parsed = feedbackInput.safeParse(input);
  if (!parsed.success)
    return failure(400, "Choose one or more whole scores from 1 to 5.");
  const { site, receipt, ...scores } = parsed.data;
  const ticket = receipt.slice(0, receipt.lastIndexOf("."));
  const expected = bindReceipt(site, ticket, now);
  if (
    !expected ||
    !timingSafeEqual(Buffer.from(receipt), Buffer.from(expected))
  )
    return failure(403, "Receipt expired or invalid for this store.");
  try {
    const url = new URL(path, site);
    const read = await reader(url.hostname, AbortSignal.timeout(9000), "json");
    const robots = new URL("/robots.txt", url);
    const policy = await read(robots, true);
    if (
      ![200, 404, 410].includes(policy.status) ||
      /^(?:[^*\n]*\*){4}/m.test(policy.body) ||
      robotsParser(robots.href, policy.body).isAllowed(
        url.href,
        "ContextubeEntry",
      ) !== true
    )
      return failure(403, "Store policy does not allow this request.");
    const result = await read(
      url,
      false,
      JSON.stringify({ receipt: ticket, ...scores }),
    );
    if (result.status === 409)
      return failure(409, "Receipt already used or report could not be saved.");
    if (result.status === 429)
      return failure(429, "The store is limiting feedback. Try later.");
    if (result.status === 403 || result.status === 404)
      return failure(403, "Feedback is disabled or the receipt has expired.");
    if (
      result.status === 200 &&
      !result.blocked &&
      JSON.parse(result.body)?.accepted === true
    )
      return { accepted: true as const, status: 200 };
  } catch {
    /* Never echo merchant responses or receipt data. */
  }
  return failure(502, "The store did not confirm the report.");
}
