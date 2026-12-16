/**
 * Pure platform-billing rules (no I/O) so they can be unit-tested.
 * PayPal is the source of truth; these functions translate its subscription
 * state into the gym's `billingStatus` / `currentPeriodEnd`.
 */
import type { BillingStatus } from "@/db/schema/app";

/** Days a gym keeps full access after a failed platform payment. */
export const PAST_DUE_GRACE_DAYS = 7;
const DAY = 86_400_000;

/** The subset of a PayPal subscription resource we rely on. */
export type PayPalSubscription = {
  id: string;
  status: "APPROVAL_PENDING" | "APPROVED" | "ACTIVE" | "SUSPENDED" | "CANCELLED" | "EXPIRED" | string;
  plan_id?: string;
  custom_id?: string;
  start_time?: string;
  billing_info?: {
    next_billing_time?: string;
    failed_payments_count?: number;
    outstanding_balance?: { value?: string; currency_code?: string };
    last_payment?: { time?: string; amount?: { value?: string; currency_code?: string } };
  };
  links?: { href: string; rel: string; method?: string }[];
};

export type BillingFields = {
  billingStatus: BillingStatus;
  trialEndsAt: Date;
  currentPeriodEnd: Date | null;
};

function date(v: string | undefined): Date | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** PayPal statuses that mean money is (or will be) collected on this subscription. */
export function isLiveSubscription(s: Pick<PayPalSubscription, "status">) {
  return s.status === "ACTIVE" || s.status === "APPROVED" || s.status === "SUSPENDED";
}

/**
 * New state for a gym given its PayPal subscription. Returns `null` when the
 * subscription says nothing actionable yet (approval pending / processing).
 * `suspended` is a platform-admin decision and is never overwritten here.
 */
export function stateFromSubscription(
  current: BillingFields,
  sub: PayPalSubscription,
): { billingStatus: BillingStatus; currentPeriodEnd: Date | null } | null {
  const next = date(sub.billing_info?.next_billing_time);
  const keepStatus = (s: BillingStatus) => (current.billingStatus === "suspended" ? "suspended" : s);
  switch (sub.status) {
    case "ACTIVE": {
      const failed = (sub.billing_info?.failed_payments_count ?? 0) > 0;
      const owed = Number(sub.billing_info?.outstanding_balance?.value ?? "0") > 0;
      return { billingStatus: keepStatus(failed || owed ? "past_due" : "active"), currentPeriodEnd: next ?? current.currentPeriodEnd };
    }
    case "SUSPENDED":
      // PayPal suspends after repeated failures (or a manual pause): payment is due.
      return { billingStatus: keepStatus("past_due"), currentPeriodEnd: current.currentPeriodEnd };
    case "CANCELLED":
    case "EXPIRED":
      // Access continues until the end of what was already paid (see isGymWritable).
      return { billingStatus: keepStatus("canceled"), currentPeriodEnd: current.currentPeriodEnd };
    default:
      return null;
  }
}

/**
 * When a new subscription should start charging: not before the free trial or
 * an already-paid period ends, so nobody pays twice for the same days.
 * Returns undefined to start now.
 */
export function subscriptionStartTime(g: Pick<BillingFields, "trialEndsAt" | "currentPeriodEnd">, now = new Date()) {
  const paidUntil = Math.max(g.trialEndsAt.getTime(), g.currentPeriodEnd?.getTime() ?? 0);
  // PayPal needs start_time comfortably in the future; below 1h just start now.
  return paidUntil - now.getTime() > 3_600_000 ? new Date(paidUntil) : undefined;
}

/** Whether a gym may create/modify data (platform subscription state). */
export function isGymWritable(g: BillingFields, now = new Date()) {
  const t = now.getTime();
  switch (g.billingStatus) {
    case "active":
      // Safety net if a renewal was missed by both the webhook and the daily sync.
      return !g.currentPeriodEnd || g.currentPeriodEnd.getTime() + PAST_DUE_GRACE_DAYS * DAY > t;
    case "trialing":
      return g.trialEndsAt.getTime() > t;
    case "past_due": {
      const end = g.currentPeriodEnd ?? g.trialEndsAt;
      return end.getTime() + PAST_DUE_GRACE_DAYS * DAY > t;
    }
    case "canceled":
      // Paid days (or remaining trial days) are honoured after cancellation.
      return Math.max(g.trialEndsAt.getTime(), g.currentPeriodEnd?.getTime() ?? 0) > t;
    default:
      return false;
  }
}

/** Extracts the subscription id a webhook event is about, if any. */
export function subscriptionIdFromEvent(ev: { event_type?: unknown; resource?: unknown }): string | null {
  const type = typeof ev.event_type === "string" ? ev.event_type : "";
  const r = (ev.resource ?? {}) as Record<string, unknown>;
  const id = type.startsWith("BILLING.SUBSCRIPTION.") ? r.id : type.startsWith("PAYMENT.SALE.") ? r.billing_agreement_id : null;
  return typeof id === "string" && /^I-[A-Z0-9]{6,40}$/.test(id) ? id : null;
}
