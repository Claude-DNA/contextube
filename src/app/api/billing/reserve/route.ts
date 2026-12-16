import { billingRoute } from "@/lib/billing/auth";
import { maxHold } from "@/lib/billing/catalog";
import { BillingError, reserve, wallet } from "@/lib/billing/store";

export const dynamic = "force-dynamic";

/** Holds CT before Studio calls a managed model. */
export function POST(req: Request) {
  return billingRoute(req, async ({ uid, verified, service, limit, ref }) => {
    if (verified !== true) throw new BillingError("Verify your Studio email to use credits.");
    if (
      typeof service !== "string" ||
      !/^[a-z]{1,32}$/.test(service) ||
      typeof ref !== "string" ||
      !/^[\w-]{8,100}$/.test(ref) ||
      typeof limit !== "number" ||
      !Number.isSafeInteger(limit) ||
      limit <= 0 ||
      limit > maxHold
    )
      throw new BillingError("Invalid reservation.");
    await wallet(uid as string, reserve(service, limit, ref));
    return { ok: true };
  });
}
