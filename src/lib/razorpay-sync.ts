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
  const baseCredits = BASE_PLAN_LIMITS[planLower] ?? 20;

  await db
    .prepare(
      "UPDATE profiles SET plan = ?, credits = ?, billing_cycle_tours_used = 0, trial_ends_at = ? WHERE id = ?",
    )
    .bind(planLower, baseCredits, periodEndIso, userId)
    .run();

  await db
    .prepare("UPDATE subscriptions SET status = 'active', end_date = ? WHERE razorpay_subscription_id = ?")
    .bind(periodEndIso, subscriptionId)
    .run();

  // Record 25% recurring referral commission idempotently
  if (paymentId) {
    try {
      const existingComm: any = await db
        .prepare("SELECT id FROM referral_commissions WHERE payment_reference_id = ? LIMIT 1")
        .bind(paymentId)
        .first();

      if (!existingComm) {
        const attrRow: any = await db
          .prepare("SELECT referrer_user_id, referral_code_id FROM referral_attributions WHERE referred_user_id = ? LIMIT 1")
          .bind(userId)
          .first();

        if (attrRow?.referrer_user_id) {
          let commissionPercent = 25.0;
          if (attrRow.referral_code_id) {
            const codeRow: any = await db
              .prepare("SELECT commission_percent FROM referral_codes WHERE id = ? LIMIT 1")
              .bind(attrRow.referral_code_id)
              .first();
            if (codeRow?.commission_percent) {
              commissionPercent = Number(codeRow.commission_percent);
            }
          }
          const finalAmount = amountInr || PLAN_PRICES_INR[planLower] || 499;
          const commissionAmount = Math.round(finalAmount * (commissionPercent / 100) * 100) / 100;
          await db
            .prepare(
              `INSERT INTO referral_commissions
               (id, referrer_user_id, referred_user_id, payment_source, payment_reference_id, plan_name, payment_amount_inr, commission_percent, commission_amount_inr, status, created_at)
               VALUES (?, ?, ?, 'razorpay_subscription', ?, ?, ?, ?, ?, 'approved', datetime('now'))`,
            )
            .bind(
              crypto.randomUUID(),
              attrRow.referrer_user_id,
              userId,
              paymentId,
              planLower,
              finalAmount,
              commissionPercent,
              commissionAmount,
            )
            .run();
        }
      }
    } catch (commErr) {
      console.warn("Razorpay renewal referral commission warning:", commErr);
    }
  }

  return { plan: planLower, credits: baseCredits, trial_ends_at: periodEndIso };
}

export async function syncExpiredUserSubscription(
  db: any,
  userId: string,
  force = false,
): Promise<{ renewed: boolean; plan?: string; credits?: number; trial_ends_at?: string } | null> {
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
      db.prepare("SELECT plan, trial_ends_at FROM profiles WHERE id = ? LIMIT 1").bind(userId).first(),
      db
        .prepare(
          "SELECT razorpay_subscription_id, plan, amount_inr, end_date FROM subscriptions WHERE user_id = ? AND razorpay_subscription_id LIKE 'sub_%' ORDER BY created_at DESC LIMIT 1",
        )
        .bind(userId)
        .first(),
    ]);

    if (!subRow?.razorpay_subscription_id) return null;

    const subId = subRow.razorpay_subscription_id;
    const authHeader = "Basic " + btoa(`${keyId}:${keySecret}`);
    const rzpRes = await fetch(`https://api.razorpay.com/v1/subscriptions/${encodeURIComponent(subId)}`, {
      headers: { Authorization: authHeader },
    });
    if (!rzpRes.ok) return null;

    const rzpSub: any = await rzpRes.json();
    const rzpEndSec = Number(rzpSub?.current_end || rzpSub?.charge_at || 0);
    const rzpEndMs = rzpEndSec * 1000;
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
      const planLower = (
        PLAN_ID_TO_NAME[rzpSub.plan_id] ||
        subRow.plan ||
        "pro"
      ).toLowerCase();
      const periodEndIso = new Date(rzpEndMs).toISOString();
      const paymentRef = `${subId}_cycle_${rzpSub.paid_count || rzpEndSec}`;

      const result = await applyRazorpayRenewalToD1(db, {
        userId,
        subscriptionId: subId,
        planLower,
        periodEndIso,
        paymentId: paymentRef,
        amountInr: subRow.amount_inr || PLAN_PRICES_INR[planLower] || 499,
      });

      return { renewed: true, ...result };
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

    const userIds: string[] = (expiredRows?.results || []).map((r: any) => r.user_id).filter(Boolean);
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
