import { describe, expect, it } from "vitest";
import {
  isGymWritable,
  isLiveSubscription,
  stateFromSubscription,
  subscriptionIdFromEvent,
  subscriptionStartTime,
  type BillingFields,
} from "@/lib/billing-state";

const NOW = new Date("2026-12-16T12:00:00Z");
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000);
const gym = (o: Partial<BillingFields> = {}): BillingFields => ({ billingStatus: "trialing", trialEndsAt: day(10), currentPeriodEnd: null, ...o });

describe("stateFromSubscription", () => {
  it("activates and records the next billing date", () => {
    const r = stateFromSubscription(gym(), { id: "I-ABCDEFGH", status: "ACTIVE", billing_info: { next_billing_time: day(30).toISOString() } });
    expect(r).toEqual({ billingStatus: "active", currentPeriodEnd: day(30) });
  });
  it("marks past due on failed payments or an outstanding balance", () => {
    expect(stateFromSubscription(gym(), { id: "I-ABCDEFGH", status: "ACTIVE", billing_info: { failed_payments_count: 1 } })?.billingStatus).toBe("past_due");
    expect(stateFromSubscription(gym(), { id: "I-ABCDEFGH", status: "ACTIVE", billing_info: { outstanding_balance: { value: "9.00" } } })?.billingStatus).toBe(
      "past_due",
    );
    expect(stateFromSubscription(gym(), { id: "I-ABCDEFGH", status: "SUSPENDED" })?.billingStatus).toBe("past_due");
  });
  it("keeps the paid period on cancellation", () => {
    const r = stateFromSubscription(gym({ billingStatus: "active", currentPeriodEnd: day(12) }), { id: "I-ABCDEFGH", status: "CANCELLED" });
    expect(r).toEqual({ billingStatus: "canceled", currentPeriodEnd: day(12) });
  });
  it("never lifts a platform suspension", () => {
    const r = stateFromSubscription(gym({ billingStatus: "suspended" }), { id: "I-ABCDEFGH", status: "ACTIVE" });
    expect(r?.billingStatus).toBe("suspended");
  });
  it("ignores subscriptions that are not approved yet", () => {
    expect(stateFromSubscription(gym(), { id: "I-ABCDEFGH", status: "APPROVAL_PENDING" })).toBeNull();
    expect(stateFromSubscription(gym(), { id: "I-ABCDEFGH", status: "APPROVED" })).toBeNull();
  });
  it("knows which statuses still bill", () => {
    expect(["ACTIVE", "APPROVED", "SUSPENDED"].every((s) => isLiveSubscription({ status: s }))).toBe(true);
    expect(["CANCELLED", "EXPIRED", "APPROVAL_PENDING"].some((s) => isLiveSubscription({ status: s }))).toBe(false);
  });
});

describe("subscriptionStartTime", () => {
  it("starts billing when the trial ends", () => {
    expect(subscriptionStartTime(gym(), NOW)).toEqual(day(10));
  });
  it("does not charge twice for an already paid period", () => {
    expect(subscriptionStartTime(gym({ trialEndsAt: day(-20), currentPeriodEnd: day(5) }), NOW)).toEqual(day(5));
  });
  it("starts now when nothing is left", () => {
    expect(subscriptionStartTime(gym({ trialEndsAt: day(-1) }), NOW)).toBeUndefined();
    expect(subscriptionStartTime(gym({ trialEndsAt: new Date(NOW.getTime() + 30 * 60_000) }), NOW)).toBeUndefined();
  });
});

describe("isGymWritable", () => {
  it("follows the trial", () => {
    expect(isGymWritable(gym(), NOW)).toBe(true);
    expect(isGymWritable(gym({ trialEndsAt: day(-1) }), NOW)).toBe(false);
  });
  it("gives a grace period when a payment fails", () => {
    expect(isGymWritable(gym({ billingStatus: "past_due", trialEndsAt: day(-40), currentPeriodEnd: day(-3) }), NOW)).toBe(true);
    expect(isGymWritable(gym({ billingStatus: "past_due", trialEndsAt: day(-40), currentPeriodEnd: day(-8) }), NOW)).toBe(false);
  });
  it("honours paid days after cancellation", () => {
    expect(isGymWritable(gym({ billingStatus: "canceled", trialEndsAt: day(-40), currentPeriodEnd: day(4) }), NOW)).toBe(true);
    expect(isGymWritable(gym({ billingStatus: "canceled", trialEndsAt: day(-40), currentPeriodEnd: day(-1) }), NOW)).toBe(false);
    expect(isGymWritable(gym({ billingStatus: "canceled", trialEndsAt: day(3) }), NOW)).toBe(true);
  });
  it("locks an active gym whose renewal is long overdue (missed sync)", () => {
    expect(isGymWritable(gym({ billingStatus: "active", trialEndsAt: day(-60), currentPeriodEnd: day(-10) }), NOW)).toBe(false);
    expect(isGymWritable(gym({ billingStatus: "active", trialEndsAt: day(-60), currentPeriodEnd: day(20) }), NOW)).toBe(true);
  });
  it("locks suspended gyms", () => {
    expect(isGymWritable(gym({ billingStatus: "suspended" }), NOW)).toBe(false);
  });
});

describe("subscriptionIdFromEvent", () => {
  it("reads subscription and sale events", () => {
    expect(subscriptionIdFromEvent({ event_type: "BILLING.SUBSCRIPTION.ACTIVATED", resource: { id: "I-ABCDEF123" } })).toBe("I-ABCDEF123");
    expect(subscriptionIdFromEvent({ event_type: "PAYMENT.SALE.COMPLETED", resource: { id: "SALE1", billing_agreement_id: "I-ABCDEF123" } })).toBe("I-ABCDEF123");
  });
  it("rejects anything else", () => {
    expect(subscriptionIdFromEvent({ event_type: "CHECKOUT.ORDER.APPROVED", resource: { id: "I-ABCDEF123" } })).toBeNull();
    expect(subscriptionIdFromEvent({ event_type: "BILLING.SUBSCRIPTION.ACTIVATED", resource: { id: "../../v1/x" } })).toBeNull();
    expect(subscriptionIdFromEvent({ event_type: "BILLING.SUBSCRIPTION.ACTIVATED", resource: { id: 42 } })).toBeNull();
    expect(subscriptionIdFromEvent({})).toBeNull();
  });
});
