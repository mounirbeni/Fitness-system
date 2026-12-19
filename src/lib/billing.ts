import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { gym } from "@/db/schema/app";
import { audit } from "./audit";
import { isLiveSubscription, stateFromSubscription, type PayPalSubscription } from "./billing-state";
import { cancelSubscription, getSubscription, isAcceptedPlan, isMissingSubscription } from "./paypal";
import { reportError } from "./error-report";

export type SyncSource = "return" | "webhook" | "cron" | "owner";

export type SyncResult =
  | { ok: true; changed: boolean; status: string }
  | { ok: false; reason: "plan" | "gym" | "stale" | "duplicate" };

/**
 * Applies a PayPal subscription (always freshly fetched from PayPal — never
 * taken from a request body) to the gym it belongs to.
 *
 * - The gym comes from `custom_id`, which only our server sets.
 * - A second live subscription for a gym that already pays is cancelled at
 *   PayPal so the owner is never charged twice.
 * - A replacement for a suspended/cancelled subscription takes over, and the
 *   suspended one is cancelled so it cannot resume billing.
 */
export async function applySubscription(
  sub: PayPalSubscription,
  opts: { source: SyncSource; actorId?: string | null; expectGymId?: string },
): Promise<SyncResult> {
  if (!isAcceptedPlan(sub.plan_id)) {
    await reportError(new Error("Subscription on an unknown PayPal plan ignored"), { source: "billing", level: "warning", context: { subscriptionId: sub.id, planId: sub.plan_id, via: opts.source } });
    return { ok: false, reason: "plan" };
  }
  const gymId = sub.custom_id;
  if (!gymId || (opts.expectGymId && gymId !== opts.expectGymId)) return { ok: false, reason: "gym" };

  const [before] = await db.select({ linked: gym.paypalSubscriptionId }).from(gym).where(eq(gym.id, gymId));
  if (!before) return { ok: false, reason: "gym" };

  // Another subscription is already linked: decide which one wins before locking.
  let replaces: string | null = null;
  if (before.linked && before.linked !== sub.id) {
    if (!isLiveSubscription(sub)) return { ok: false, reason: "stale" }; // old/abandoned one
    const other = await fetchLinkedSubscription(gymId, before.linked, opts.source, opts.actorId);
    if (!other) {
      before.linked = null; // it no longer exists at PayPal: the new one simply takes its place
    } else if (other.status === "ACTIVE" || other.status === "APPROVED") {
      await cancelSubscription(sub.id, "Duplicate subscription: this gym already has an active one");
      await audit(db, {
        gymId,
        actorId: opts.actorId ?? null,
        action: "billing.duplicate_canceled",
        entityType: "gym",
        entityId: gymId,
        severity: "warning",
        metadata: { kept: before.linked, canceled: sub.id, source: opts.source },
      });
      return { ok: false, reason: "duplicate" };
    } else {
      replaces = other.status === "SUSPENDED" ? before.linked : null;
    }
  }

  const result = await db.transaction(async (tx) => {
    const [g] = await tx.select().from(gym).where(eq(gym.id, gymId)).for("update");
    if (!g) return { ok: false, reason: "gym" } as const;
    if (g.paypalSubscriptionId !== before.linked) return { ok: false, reason: "stale" } as const; // raced; next event/sync settles it

    const next = stateFromSubscription(g, sub);
    const linkChanged = g.paypalSubscriptionId !== sub.id;
    const statusChanged = next !== null && next.billingStatus !== g.billingStatus;
    const periodChanged = next !== null && next.currentPeriodEnd?.getTime() !== g.currentPeriodEnd?.getTime();
    if (!linkChanged && !statusChanged && !periodChanged) return { ok: true, changed: false, status: g.billingStatus } as const;

    await tx
      .update(gym)
      .set({
        paypalSubscriptionId: sub.id,
        ...(next ? { billingStatus: next.billingStatus, currentPeriodEnd: next.currentPeriodEnd } : {}),
      })
      .where(eq(gym.id, gymId));

    if (linkChanged) {
      await audit(tx, {
        gymId,
        actorId: opts.actorId ?? null,
        action: "billing.subscription_linked",
        entityType: "gym",
        entityId: gymId,
        metadata: { subscriptionId: sub.id, previous: g.paypalSubscriptionId, paypalStatus: sub.status, source: opts.source },
      });
    }
    if (statusChanged) {
      const to = next!.billingStatus;
      await audit(tx, {
        gymId,
        actorId: opts.actorId ?? null,
        action: "billing.status_changed",
        entityType: "gym",
        entityId: gymId,
        severity: to === "past_due" || to === "canceled" ? "warning" : "info",
        metadata: { from: g.billingStatus, to, paypalStatus: sub.status, subscriptionId: sub.id, source: opts.source },
      });
    }
    return { ok: true, changed: true, status: next?.billingStatus ?? g.billingStatus } as const;
  });

  if (result.ok && replaces) {
    await cancelSubscription(replaces, "Replaced by a new subscription").catch((e) => reportError(e, { source: "billing", gymId, context: { step: "cancel_replaced_subscription", subscriptionId: replaces } }));
  }
  return result;
}

/**
 * Clears a link to a subscription PayPal no longer knows (404). The gym keeps
 * its billing status and dates; the owner can simply subscribe again.
 */
export async function unlinkMissingSubscription(gymId: string, subscriptionId: string, source: SyncSource, actorId?: string | null) {
  const cleared = await db
    .update(gym)
    .set({ paypalSubscriptionId: null })
    .where(and(eq(gym.id, gymId), eq(gym.paypalSubscriptionId, subscriptionId)))
    .returning({ id: gym.id });
  if (!cleared.length) return;
  await reportError(new Error("Linked PayPal subscription not found at PayPal; link cleared"), { source: "billing", level: "warning", gymId, context: { subscriptionId, via: source } });
  await audit(db, {
    gymId,
    actorId: actorId ?? null,
    action: "billing.subscription_unlinked",
    entityType: "gym",
    entityId: gymId,
    severity: "warning",
    metadata: { subscriptionId, reason: "not_found_at_paypal", source },
  });
}

/** Fetches a gym's linked subscription; unlinks it if PayPal no longer knows it. */
export async function fetchLinkedSubscription(gymId: string, subscriptionId: string, source: SyncSource, actorId?: string | null) {
  try {
    return await getSubscription(subscriptionId);
  } catch (e) {
    if (!isMissingSubscription(e)) throw e;
    await unlinkMissingSubscription(gymId, subscriptionId, source, actorId);
    return null;
  }
}

/** Re-reads a gym's linked subscription from PayPal and applies it. */
export async function syncGymBilling(gymId: string, source: SyncSource, actorId?: string | null) {
  const [g] = await db.select({ linked: gym.paypalSubscriptionId }).from(gym).where(eq(gym.id, gymId));
  if (!g?.linked) return null;
  const sub = await fetchLinkedSubscription(gymId, g.linked, source, actorId);
  return sub ? applySubscription(sub, { source, actorId, expectGymId: gymId }) : null;
}
