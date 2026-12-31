import { getEnv } from "./env";

const BASE_PLAN_LIMITS: Record<string, number> = {
  basic: 5,
  pro: 20,
  agency: 50,
};

const PLAN_PRICES_INR: Record<string, number> = {
  basic: 499,
  pro: 1499,
  agency: 2999,
};

// Reverse lookup if Razorpay plan_id is available
const PLAN_ID_TO_NAME: Record<string, string> = {
  plan_TG3QOVMzMRt5sz: "basic",
  plan_TG3QtyAtMlA9V5: "pro",
  plan_TG3RnJeND7hh9t: "agency",
};

const syncCooldownMap = new Map<string, number>();
const SYNC_COOLDOWN_MS = 2 * 60 * 1000; // 2 minutes per user

export function renewalEndIso(value: unknown): string | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const seconds = Number(value);
  const date = new Date(seconds * 1000);
  if (!Number.isSafeInteger(seconds) || seconds <= 0 || !Number.isFinite(date.getTime()))
    return null;
  return date.getUTCFullYear() <= 9999 ? date.toISOString() : null;
}

export async function applyRazorpayRenewalToD1(
  db: any,
  params: {
    userId: string;
    subscriptionId: string;
    planLower: string;
    periodEndIso: string;
    paymentId?: string;
    amountInr?: number;
  },
) {
  const { userId, subscriptionId, planLower, periodEndIso, paymentId, amountInr } = params;
  const baseCredits = BASE_PLAN_LIMITS[planLower];
  if (!Number.isInteger(baseCredits) || !Number.isFinite(Date.parse(periodEndIso))) return null;

  // D1 runs this batch in one SQLite transaction. Only the latest recurring
  // subscription can advance, and both stored validity dates are lower bounds.
  // changes() links each write to the preceding statement in this batch.
  const advance = db
    .prepare(
      `
    UPDATE subscriptions
    SET end_date = ?, status = CASE WHEN status = 'cancelled' THEN status ELSE 'active' END
    WHERE user_id = ? AND razorpay_subscription_id = ?
      AND id = (SELECT id FROM subscriptions
                WHERE user_id = ? AND substr(razorpay_subscription_id, 1, 4) = 'sub_'
                ORDER BY julianday(created_at) DESC, rowid DESC LIMIT 1)
      AND (end_date IS NULL OR julianday(end_date) < julianday(?))
      AND EXISTS (SELECT 1 FROM profiles WHERE id = ?
                  AND (trial_ends_at IS NULL OR julianday(trial_ends_at) < julianday(?)))
  `,
    )
    .bind(periodEndIso, userId, subscriptionId, userId, periodEndIso, userId, periodEndIso);

  // An allowance includes the plan quota. Carry only extras not already used
  // above the previous quota. SQLite evaluates the RHS against the old row.
  const reset = db
    .prepare(
      `
    UPDATE profiles SET
      credits = ? + MAX(0, credits - MAX(billing_cycle_tours_used,
        CASE LOWER(plan) WHEN 'basic' THEN ? WHEN 'pro' THEN ? WHEN 'agency' THEN ? ELSE credits END)),
      plan = ?, billing_cycle_tours_used = 0, trial_ends_at = ?
    WHERE id = ? AND changes() = 1
    RETURNING credits
  `,
    )
    .bind(
      baseCredits,
      BASE_PLAN_LIMITS.basic,
      BASE_PLAN_LIMITS.pro,
      BASE_PLAN_LIMITS.agency,
      planLower,
      periodEndIso,
      userId,
    );

  const statements = [advance, reset];
  if (paymentId) {
    const amount = amountInr || PLAN_PRICES_INR[planLower] || 499;
    statements.push(
      db
        .prepare(
          `
      INSERT INTO referral_commissions
        (id, referrer_user_id, referred_user_id, payment_source, payment_reference_id,
         plan_name, payment_amount_inr, commission_percent, commission_amount_inr, status, created_at)
      SELECT ?, a.referrer_user_id, a.referred_user_id, 'razorpay_subscription', ?, ?, ?,
             COALESCE(NULLIF(c.commission_percent, 0), 25),
             ROUND(? * COALESCE(NULLIF(c.commission_percent, 0), 25) / 100.0, 2),
             'approved', datetime('now')
      FROM referral_attributions a LEFT JOIN referral_codes c ON c.id = a.referral_code_id
      WHERE changes() = 1 AND a.referred_user_id = ?
        AND NOT EXISTS (SELECT 1 FROM referral_commissions WHERE payment_reference_id = ?)
      LIMIT 1
    `,
        )
        .bind(crypto.randomUUID(), paymentId, planLower, amount, amount, userId, paymentId),
    );
  }

  const [, profile] = await db.batch(statements);
  const updated = profile.results[0];
  return updated
    ? { plan: planLower, credits: updated.credits, trial_ends_at: periodEndIso }
    : null;
}

export async function syncExpiredUserSubscription(
  db: any,
  userId: string,
  force = false,
): Promise<{
  renewed: boolean;
  plan?: string;
  credits?: number;
  trial_ends_at?: string;
  billing_cycle_tours_used?: number;
} | null> {
  if (!db || !userId) return null;

  const lastChecked = syncCooldownMap.get(userId) || 0;
  if (!force && Date.now() - lastChecked < SYNC_COOLDOWN_MS) {
    return null;
  }
  syncCooldownMap.set(userId, Date.now());

  const keyId = getEnv("VITE_RAZORPAY_KEY_ID") || "";
  const keySecret = getEnv("RAZORPAY_KEY_SECRET") || "";
  if (!keyId || !keySecret) return null;

  try {
    const [profileRow, subRow]: any[] = await Promise.all([
      db
        .prepare("SELECT plan, trial_ends_at FROM profiles WHERE id = ? LIMIT 1")
        .bind(userId)
        .first(),
      db
        .prepare(
          "SELECT razorpay_subscription_id, plan, amount_inr, end_date FROM subscriptions WHERE user_id = ? AND substr(razorpay_subscription_id, 1, 4) = 'sub_' ORDER BY julianday(created_at) DESC, rowid DESC LIMIT 1",
        )
        .bind(userId)
        .first(),
    ]);

    if (!subRow?.razorpay_subscription_id) return null;

    const subId = subRow.razorpay_subscription_id;
    const authHeader = "Basic " + btoa(`${keyId}:${keySecret}`);
    const rzpRes = await fetch(
      `https://api.razorpay.com/v1/subscriptions/${encodeURIComponent(subId)}`,
      {
        headers: { Authorization: authHeader },
      },
    );
    if (!rzpRes.ok) return null;

    const rzpSub: any = await rzpRes.json();
    const periodEndIso = renewalEndIso(rzpSub?.current_end);
    if (!periodEndIso) return { renewed: false };
    const rzpEndMs = Date.parse(periodEndIso);
    const existingEndMs = subRow.end_date ? new Date(subRow.end_date).getTime() : 0;
    const profileExpired =
      !profileRow?.trial_ends_at || new Date(profileRow.trial_ends_at).getTime() < Date.now();

    // Renew if Razorpay confirms subscription is active (or cancelled at cycle end with paid_count > 0) and billing end is in the future
    const isPaidCurrentCycle =
      rzpSub?.status === "active" ||
      (rzpSub?.status === "cancelled" && Number(rzpSub?.paid_count || 0) > 0);
    if (
      isPaidCurrentCycle &&
      rzpEndMs > Date.now() &&
      (profileExpired || rzpEndMs > existingEndMs + 60000)
    ) {
      const planLower = (PLAN_ID_TO_NAME[rzpSub.plan_id] || subRow.plan || "pro").toLowerCase();
      const paymentRef = `${subId}_cycle_${rzpSub.paid_count || rzpSub.current_end}`;

      // An expired profile may lag an already recorded paid term. Repair
      // validity alone, without treating the same period as a second renewal.
      if (profileExpired && existingEndMs === rzpEndMs) {
        const repaired = await db
          .prepare(
            `
          UPDATE profiles SET trial_ends_at = ?
          WHERE id = ? AND (trial_ends_at IS NULL OR julianday(trial_ends_at) < julianday('now'))
            AND EXISTS (SELECT 1 FROM subscriptions
                        WHERE user_id = ? AND razorpay_subscription_id = ?
                          AND julianday(end_date) = julianday(?)
                          AND id = (SELECT id FROM subscriptions WHERE user_id = ?
                                    AND substr(razorpay_subscription_id, 1, 4) = 'sub_'
                                    ORDER BY julianday(created_at) DESC, rowid DESC LIMIT 1))
          RETURNING plan, credits, trial_ends_at, billing_cycle_tours_used
        `,
          )
          .bind(periodEndIso, userId, userId, subId, periodEndIso, userId)
          .first();
        return repaired ? { renewed: true, ...repaired } : { renewed: false };
      }
      const result = await applyRazorpayRenewalToD1(db, {
        userId,
        subscriptionId: subId,
        planLower,
        periodEndIso,
        paymentId: paymentRef,
        amountInr: subRow.amount_inr || PLAN_PRICES_INR[planLower] || 499,
      });

      return result ? { renewed: true, ...result } : { renewed: false };
    }
  } catch (err) {
    console.warn(`syncExpiredUserSubscription(${userId}) failed:`, err);
  }
  return { renewed: false };
}

let lastBatchSyncAt = 0;

export async function syncAllExpiredRazorpaySubscriptions(db: any, force = false): Promise<number> {
  if (!db) return 0;
  if (!force && Date.now() - lastBatchSyncAt < SYNC_COOLDOWN_MS) return 0;
  lastBatchSyncAt = Date.now();

  try {
    const nowIso = new Date().toISOString();
    const expiredRows: any = await db
      .prepare(
        `SELECT DISTINCT p.id as user_id
         FROM profiles p
         INNER JOIN subscriptions s ON s.user_id = p.id
         WHERE p.plan != 'trial'
           AND (p.trial_ends_at IS NULL OR p.trial_ends_at < ?)
           AND s.razorpay_subscription_id LIKE 'sub_%'
         LIMIT 50`,
      )
      .bind(nowIso)
      .all();

    const userIds: string[] = (expiredRows?.results || [])
      .map((r: any) => r.user_id)
      .filter(Boolean);
    let renewedCount = 0;

    for (let i = 0; i < userIds.length; i += 5) {
      const chunk = userIds.slice(i, i + 5);
      const results = await Promise.all(
        chunk.map((uid) => syncExpiredUserSubscription(db, uid, force)),
      );
      renewedCount += results.filter((r) => r?.renewed).length;
    }

    return renewedCount;
  } catch (err) {
    console.warn("syncAllExpiredRazorpaySubscriptions failed:", err);
    return 0;
  }
}
