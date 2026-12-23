import "server-only";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { cashSession, client, gymSite, lead, payment, plan, productSale, subscription, type PaymentMethod } from "@/db/schema/app";
import { AppError } from "@/lib/errors";
import { nextCounter } from "@/lib/counters";
import { addDays, periodEnd } from "@/lib/dates";
import { audit } from "@/lib/audit";
import type { GymContext } from "@/lib/context";
import { planMonths } from "@/lib/plan-value";
import { parseFacts } from "@/lib/site-facts";

/** Loads a client of the current gym (row-locked) or throws not_found. */
export async function getClientForUpdate(tx: Tx, gymId: string, clientId: string) {
  const [c] = await tx
    .select()
    .from(client)
    .where(and(eq(client.id, clientId), eq(client.gymId, gymId)))
    .for("update");
  if (!c) throw new AppError("not_found");
  return c;
}

/** Sum of non-voided payments for a subscription, in centimes. */
export async function paidForSubscription(tx: Tx, subscriptionId: string): Promise<number> {
  const [r] = await tx
    .select({ total: sql<string>`coalesce(sum(${payment.amount}), 0)` })
    .from(payment)
    .where(and(eq(payment.subscriptionId, subscriptionId), isNull(payment.voidedAt)));
  return Number(r.total);
}

/**
 * The open cash register of this staff member, if any. Row-locked, so a payment
 * and the closing count can never overlap (the count would miss that payment).
 */
export async function openCashSessionOf(tx: Tx, gymId: string, userId: string) {
  const [s] = await tx
    .select()
    .from(cashSession)
    .where(and(eq(cashSession.gymId, gymId), eq(cashSession.openedBy, userId), isNull(cashSession.closedAt)))
    .limit(1)
    .for("update");
  return s ?? null;
}

/**
 * Default start date for a new subscription: today, or the day after the
 * latest non-canceled subscription ends (seamless renewal).
 */
export async function defaultStartDate(tx: Tx, gymId: string, clientId: string, today: string) {
  const [last] = await tx
    .select({ endDate: subscription.endDate })
    .from(subscription)
    .where(and(eq(subscription.gymId, gymId), eq(subscription.clientId, clientId), sql`${subscription.status} <> 'canceled'`))
    .orderBy(desc(subscription.endDate))
    .limit(1);
  if (last && last.endDate >= today) return addDays(last.endDate, 1);
  return today;
}

export async function recordPaymentTx(
  tx: Tx,
  ctx: GymContext,
  p: { clientId: string; subscriptionId?: string | null; amount: number; method: PaymentMethod; note?: string },
) {
  if (p.amount <= 0) throw new AppError("amount_invalid");

  let cashSessionId: string | null = null;
  if (p.method === "cash") {
    const s = await openCashSessionOf(tx, ctx.gym.id, ctx.user.id);
    if (!s) throw new AppError("cash_closed");
    cashSessionId = s.id;
  }

  if (p.subscriptionId) {
    const [sub] = await tx
      .select()
      .from(subscription)
      .where(and(eq(subscription.id, p.subscriptionId), eq(subscription.gymId, ctx.gym.id)))
      .for("update");
    if (!sub || sub.clientId !== p.clientId) throw new AppError("not_found");
    if (sub.status === "canceled") throw new AppError("subscription_canceled");
    const remaining = sub.price - (await paidForSubscription(tx, sub.id));
    // Guards against typos like 25000 instead of 250.
    if (p.amount > remaining) throw new AppError("amount_exceeds_balance", { remaining });
  }

  const receiptNumber = await nextCounter(tx, ctx.gym.id, "receipt");
  const [row] = await tx
    .insert(payment)
    .values({
      gymId: ctx.gym.id,
      clientId: p.clientId,
      subscriptionId: p.subscriptionId ?? null,
      receiptNumber,
      amount: p.amount,
      method: p.method,
      cashSessionId,
      receivedBy: ctx.user.id,
      note: p.note,
    })
    .returning();

  await audit(tx, {
    gymId: ctx.gym.id,
    actorId: ctx.user.id,
    action: "payment.recorded",
    entityType: "payment",
    entityId: row.id,
    metadata: { amount: p.amount, method: p.method, receiptNumber, clientId: p.clientId },
  });
  return row;
}

/** How many people may take this plan: the yearly offer of a premium gym can be limited. null = no limit. */
async function planSpots(tx: Tx, ctx: GymContext, p: typeof plan.$inferSelect): Promise<number | null> {
  if (!ctx.gym.premium || p.sessionsLimit || planMonths(p) !== 12) return null;
  const [s] = await tx.select({ facts: gymSite.facts }).from(gymSite).where(eq(gymSite.gymId, ctx.gym.id));
  return parseFacts(s?.facts).yearSpots;
}

/** Once its last place is sold a limited plan is switched off: it leaves the public page and the desk for good. */
async function closePlanWhenFull(tx: Tx, ctx: GymContext, planId: string, spots: number) {
  const [r] = await tx
    .select({ people: sql<string>`count(distinct ${subscription.clientId})` })
    .from(subscription)
    .where(and(eq(subscription.planId, planId), sql`${subscription.status} <> 'canceled'`));
  if (Number(r.people) < spots) return;
  await tx.update(plan).set({ active: false }).where(eq(plan.id, planId));
  await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: "plan.deactivated", entityType: "plan", entityId: planId, metadata: { spots } });
}

export async function sellSubscriptionTx(
  tx: Tx,
  ctx: GymContext,
  s: {
    clientId: string;
    planId: string;
    startDate: string;
    discount: number;
    amountPaid: number;
    method: PaymentMethod;
    notes?: string;
  },
) {
  const [p] = await tx
    .select()
    .from(plan)
    .where(and(eq(plan.id, s.planId), eq(plan.gymId, ctx.gym.id)));
  if (!p || !p.active) throw new AppError("plan_unavailable");
  const spots = await planSpots(tx, ctx, p);
  if (spots) {
    // One sale at a time, so that the last place is never sold twice.
    const [locked] = await tx.select({ active: plan.active }).from(plan).where(eq(plan.id, p.id)).for("update");
    if (!locked?.active) throw new AppError("plan_unavailable");
  }
  if (s.discount > 0 && !ctx.can("subscriptions.manage")) throw new AppError("discount_forbidden");
  if (s.discount > p.price) throw new AppError("discount_too_large");

  const price = p.price - s.discount;
  if (s.amountPaid > price) throw new AppError("amount_exceeds_balance", { remaining: price });

  const [sub] = await tx
    .insert(subscription)
    .values({
      gymId: ctx.gym.id,
      clientId: s.clientId,
      planId: p.id,
      planName: p.name,
      startDate: s.startDate,
      endDate: periodEnd(s.startDate, p.durationValue, p.durationUnit),
      price,
      discount: s.discount,
      sessionsLimit: p.sessionsLimit,
      accessFrom: p.accessFrom,
      accessTo: p.accessTo,
      notes: s.notes,
      createdBy: ctx.user.id,
    })
    .returning();

  await audit(tx, {
    gymId: ctx.gym.id,
    actorId: ctx.user.id,
    action: "subscription.sold",
    entityType: "subscription",
    entityId: sub.id,
    severity: s.discount > 0 ? "warning" : "info",
    metadata: { plan: p.name, price, discount: s.discount, clientId: s.clientId, startDate: sub.startDate, endDate: sub.endDate },
  });

  if (spots) await closePlanWhenFull(tx, ctx, p.id, spots);

  // The renewal the member asked for, or the prospect who joined, is done.
  await tx
    .update(lead)
    .set({ status: "won" })
    .where(and(eq(lead.gymId, ctx.gym.id), eq(lead.clientId, s.clientId), inArray(lead.status, ["new", "contacted", "trial"])));

  if (s.amountPaid > 0) {
    await recordPaymentTx(tx, ctx, {
      clientId: s.clientId,
      subscriptionId: sub.id,
      amount: s.amountPaid,
      method: s.method,
    });
  }
  return sub;
}

/** Cash expected in a register = opening float + non-voided cash payments and shop sales. */
export async function expectedCashFor(tx: Tx, sessionId: string, openingFloat: number): Promise<number> {
  const [r] = await tx
    .select({ total: sql<string>`coalesce(sum(${payment.amount}), 0)` })
    .from(payment)
    .where(and(eq(payment.cashSessionId, sessionId), isNull(payment.voidedAt)));
  const [shop] = await tx
    .select({ total: sql<string>`coalesce(sum(${productSale.amount}), 0)` })
    .from(productSale)
    .where(and(eq(productSale.cashSessionId, sessionId), isNull(productSale.voidedAt)));
  return openingFloat + Number(r.total) + Number(shop.total);
}
