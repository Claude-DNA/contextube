import type { PoolClient } from "pg";
import { pool } from "../db";
import { plans, welcome, type Plan } from "./catalog";

export interface Account {
  uid: string;
  period: string;
  included: number;
  extra: number;
  customer: string | null;
  subscription: string | null;
  plan: Plan;
  paid_until: Date | null;
  frozen: boolean;
}
/** A refusal the person can act on; its message is shown in Studio. */
export class BillingError extends Error {
  status = 402;
}
export type DB = Pick<PoolClient, "query">;

/** Writes one ledger line. Returns false when this ref was already recorded, so every grant and charge applies once. */
export async function record(db: DB, uid: string, ref: string, label: string, amount: number) {
  const r = await db.query(
    "INSERT INTO ct_ledger(uid,ref,label,amount) VALUES($1,$2,$3,$4) ON CONFLICT(ref) DO NOTHING RETURNING id",
    [uid, ref, label, amount],
  );
  return !!r.rows.length;
}

/**
 * Locks one wallet row, applies the welcome grant, the free monthly allowance and expired holds,
 * runs `work`, then saves. Callers must only pass Studio accounts with a verified email.
 */
export async function locked<T>(db: DB, uid: string, work: (a: Account, db: DB) => Promise<T>) {
  await db.query("INSERT INTO ct_wallet(uid) VALUES($1) ON CONFLICT DO NOTHING", [uid]);
  const a = (await db.query("SELECT * FROM ct_wallet WHERE uid=$1 FOR UPDATE", [uid])).rows[0] as Account;
  if (!a.period && (await record(db, uid, "welcome:" + uid, "Welcome", welcome))) a.extra += welcome;
  const now = new Date();
  if (!a.paid_until || a.paid_until <= now) {
    a.plan = "free";
    const month = now.toISOString().slice(0, 7);
    if (a.period !== month) {
      const before = a.included;
      a.included = (await record(db, uid, "monthly:" + uid + ":" + month, "Monthly allowance", plans.free[1] - before))
        ? plans.free[1]
        : 0;
      a.period = month;
    }
  }
  // Release abandoned reservations after the maximum job lifetime.
  const stale = await db.query(
    "DELETE FROM ct_holds WHERE uid=$1 AND created<now()-interval '30 minutes' RETURNING *",
    [uid],
  );
  for (const h of stale.rows) {
    if (h.period === a.period) a.included += h.allowance;
    a.extra += h.extra;
  }
  const result = await work(a, db);
  await db.query(
    "UPDATE ct_wallet SET period=$2,included=$3,extra=$4,customer=$5,subscription=$6,plan=$7,paid_until=$8,frozen=$9 WHERE uid=$1",
    [uid, a.period, a.included, a.extra, a.customer, a.subscription, a.plan, a.paid_until, a.frozen],
  );
  return result;
}

/** Runs `work` on one wallet inside a transaction. */
export async function wallet<T>(uid: string, work: (a: Account, db: DB) => Promise<T>) {
  const db = await pool().connect();
  try {
    await db.query("BEGIN");
    const out = await locked(db, uid, work);
    await db.query("COMMIT");
    return out;
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
}

/** Holds up to `limit` CT for one Studio job, from the monthly allowance first. */
export function reserve(service: string, limit: number, ref: string) {
  return async (a: Account, db: DB) => {
    if (!Number.isSafeInteger(limit) || limit <= 0 || a.frozen || a.included + a.extra < limit)
      throw new BillingError(
        "Insufficient available CT or billing paused. Add funds or choose your own key in Wallet.",
      );
    const allowance = Math.min(a.included, limit);
    const r = await db.query(
      "INSERT INTO ct_holds(ref,uid,period,allowance,extra,service) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING ref",
      [ref, a.uid, a.period, allowance, limit - allowance, service],
    );
    if (!r.rows.length) throw new BillingError("Reservation already exists.");
    a.included -= allowance;
    a.extra -= limit - allowance;
  };
}

/** Charges the actual cost of a finished job and returns the rest of its hold. */
export function settle(ref: string, cost: number) {
  return async (a: Account, db: DB) => {
    const h = (await db.query("DELETE FROM ct_holds WHERE uid=$1 AND ref=$2 RETURNING *", [a.uid, ref])).rows[0];
    if (!h) throw new BillingError("Reservation expired");
    if (!Number.isSafeInteger(cost) || cost < 0 || cost > h.allowance + h.extra) throw Error("Invalid cost");
    if (h.period === a.period) a.included += Math.max(0, h.allowance - cost);
    a.extra += h.extra - Math.max(0, cost - h.allowance);
    if (cost) await record(db, a.uid, ref, h.service, -cost);
  };
}

/** What the Studio wallet page shows. */
export function summary(checkout: boolean) {
  return async (a: Account, db: DB) => ({
    included: a.included,
    extra: a.extra,
    plan: a.plan,
    until: a.paid_until,
    paused: a.frozen,
    active: !!a.subscription,
    customer: !!a.customer,
    checkout,
    held: (
      await db.query("SELECT coalesce(sum(allowance+extra),0)::int AS total FROM ct_holds WHERE uid=$1", [a.uid])
    ).rows[0].total as number,
    history: (
      await db.query("SELECT label,amount,created FROM ct_ledger WHERE uid=$1 ORDER BY id DESC LIMIT 50", [a.uid])
    ).rows,
  });
}
