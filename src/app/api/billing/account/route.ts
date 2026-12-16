import { billingRoute } from "@/lib/billing/auth";
import { BillingError, summary, wallet } from "@/lib/billing/store";
import { enabled } from "@/lib/billing/stripe";

export const dynamic = "force-dynamic";

/** Studio's wallet page: balance, holds, plan and history for one verified Studio account. */
export function POST(req: Request) {
  return billingRoute(req, async ({ uid, verified }) => {
    if (verified !== true) throw new BillingError("Verify your Studio email to activate Context Tokens.");
    return wallet(uid as string, summary(enabled()));
  });
}
