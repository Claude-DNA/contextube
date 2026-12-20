import { handle, error, json } from "@/lib/http";
import { feedbackInput, submitFeedback } from "@/lib/store-feedback";
export const POST = handle(async (req) => {
  if (!/^application\/json(?:;|$)/i.test(req.headers.get("content-type") ?? ""))
    return error(415, "content_type", "Expected JSON.");
  const reader = req.body?.getReader();
  if (!reader) return error(400, "invalid", "Missing feedback.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 1024) {
      await reader.cancel();
      return error(413, "too_large", "Maximum report size is 1024 bytes.");
    }
    chunks.push(value);
  }
  let data: unknown;
  try {
    data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return error(400, "invalid", "Malformed JSON.");
  }
  const parsed = feedbackInput.safeParse(data);
  if (!parsed.success)
    return error(
      400,
      "invalid",
      "Provide the store origin, receipt and at least one whole score from 1 to 5. Omit all other fields.",
    );
  const r = await submitFeedback(parsed.data);
  return r.accepted
    ? json({ accepted: true }, { cache: false })
    : error(r.status, "feedback_rejected", r.message);
});
