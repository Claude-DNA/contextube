import { billingRoute } from "@/lib/billing/auth";
import { BillingError, settle, wallet } from "@/lib/billing/store";

export const dynamic = "force-dynamic";

/** Charges the actual cost of a finished job (0 for a failed one) and releases the rest of its hold. */
export function POST(req: Request) {
  return billingRoute(req, async ({ uid, ref, cost }) => {
    if (typeof ref !== "string" || typeof cost !== "number") throw new BillingError("Invalid settlement.");
    await wallet(uid as string, settle(ref, cost));
    return { ok: true };
  });
}
