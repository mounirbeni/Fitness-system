"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { cashSession, payment, subscription, PAYMENT_METHODS } from "@/db/schema/app";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { requireGym } from "@/lib/context";
import { addDays, diffDays, todayIn } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { formatDh } from "@/lib/money";
import { idSchema, isoDate, money, optionalText, requiredText } from "@/lib/validation";
import {
  defaultStartDate,
  expectedCashFor,
  getClientForUpdate,
  openCashSessionOf,
  recordPaymentTx,
  sellSubscriptionTx,
} from "../domain";

function refresh(clientId?: string) {
  revalidatePath("/dashboard");
  revalidatePath("/members");
  revalidatePath("/payments");
  revalidatePath("/cash");
  if (clientId) revalidatePath(`/members/${clientId}`);
}

/* ------------------------------ Subscriptions ----------------------------- */

const sellSchema = z.object({
  clientId: idSchema,
  planId: idSchema,
  startDate: isoDate.optional().or(z.literal("").transform(() => undefined)),
  discount: money({ emptyAsZero: true }).optional().default(0),
  amountPaid: money({ emptyAsZero: true }).optional().default(0),
  method: z.enum(PAYMENT_METHODS).default("cash"),
  notes: optionalText(500),
});

export async function sellSubscriptionAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(sellSchema, formData, async (d) => {
    const ctx = await requireGym("subscriptions.sell", { write: true });
    await db.transaction(async (tx) => {
      const c = await getClientForUpdate(tx, ctx.gym.id, d.clientId);
      if (c.archivedAt) throw new AppError("client_archived");
      const today = todayIn(ctx.gym.timezone);
      const startDate = d.startDate ?? (await defaultStartDate(tx, ctx.gym.id, c.id, today));
      await sellSubscriptionTx(tx, ctx, { ...d, startDate });
    });
    refresh(d.clientId);
  });
}

async function loadSubForUpdate(gymId: string, id: string, tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) {
  const [s] = await tx
    .select()
    .from(subscription)
    .where(and(eq(subscription.id, id), eq(subscription.gymId, gymId)))
    .for("update");
  if (!s) throw new AppError("not_found");
  return s;
}

export async function freezeSubscriptionAction(input: { id: string }): Promise<ActionResult> {
  return runAction(z.object({ id: idSchema }), input, async (d) => {
    const ctx = await requireGym("subscriptions.manage", { write: true });
    let clientId = "";
    await db.transaction(async (tx) => {
      const s = await loadSubForUpdate(ctx.gym.id, d.id, tx);
      clientId = s.clientId;
      const today = todayIn(ctx.gym.timezone);
      if (s.status !== "active") throw new AppError("subscription_not_active");
      if (s.endDate < today) throw new AppError("subscription_expired");
      await tx.update(subscription).set({ status: "frozen", frozenAt: today }).where(eq(subscription.id, s.id));
      await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: "subscription.frozen", entityType: "subscription", entityId: s.id, severity: "warning" });
    });
    refresh(clientId);
  });
}

export async function unfreezeSubscriptionAction(input: { id: string }): Promise<ActionResult> {
  return runAction(z.object({ id: idSchema }), input, async (d) => {
    const ctx = await requireGym("subscriptions.manage", { write: true });
    let clientId = "";
    await db.transaction(async (tx) => {
      const s = await loadSubForUpdate(ctx.gym.id, d.id, tx);
      clientId = s.clientId;
      if (s.status !== "frozen" || !s.frozenAt) throw new AppError("subscription_not_frozen");
      const today = todayIn(ctx.gym.timezone);
      // The member gets back every day the subscription was paused.
      const days = Math.max(0, diffDays(s.frozenAt, today));
      await tx
        .update(subscription)
        .set({
          status: "active",
          frozenAt: null,
          endDate: addDays(s.endDate, days),
          totalFrozenDays: s.totalFrozenDays + days,
        })
        .where(eq(subscription.id, s.id));
      await audit(tx, {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "subscription.unfrozen",
        entityType: "subscription",
        entityId: s.id,
        metadata: { daysAdded: days },
      });
    });
    refresh(clientId);
  });
}

export async function cancelSubscriptionAction(input: { id: string; reason: string }): Promise<ActionResult> {
  return runAction(z.object({ id: idSchema, reason: requiredText(300) }), input, async (d) => {
    const ctx = await requireGym("subscriptions.manage", { write: true });
    let clientId = "";
    await db.transaction(async (tx) => {
      const s = await loadSubForUpdate(ctx.gym.id, d.id, tx);
      clientId = s.clientId;
      if (s.status === "canceled") throw new AppError("subscription_canceled");
      await tx
        .update(subscription)
        .set({ status: "canceled", canceledAt: new Date(), cancelReason: d.reason })
        .where(eq(subscription.id, s.id));
      await audit(tx, {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "subscription.canceled",
        entityType: "subscription",
        entityId: s.id,
        severity: "critical",
        metadata: { reason: d.reason, plan: s.planName, price: s.price },
      });
    });
    refresh(clientId);
  });
}

/* -------------------------------- Payments -------------------------------- */

const paymentSchema = z.object({
  clientId: idSchema,
  subscriptionId: z
    .string()
    .optional()
    .transform((v) => (v ? v : undefined))
    .pipe(idSchema.optional()),
  amount: money({ min: 1 }),
  method: z.enum(PAYMENT_METHODS),
  note: optionalText(300),
});

export async function recordPaymentAction(_: ActionResult | null, formData: FormData): Promise<ActionResult<{ receiptNumber: number }>> {
  return runAction(paymentSchema, formData, async (d) => {
    const ctx = await requireGym("payments.create", { write: true });
    const row = await db.transaction(async (tx) => {
      await getClientForUpdate(tx, ctx.gym.id, d.clientId);
      return recordPaymentTx(tx, ctx, d);
    });
    refresh(d.clientId);
    return { receiptNumber: row.receiptNumber };
  });
}

export async function voidPaymentAction(input: { id: string; reason: string }): Promise<ActionResult> {
  return runAction(z.object({ id: idSchema, reason: requiredText(300) }), input, async (d) => {
    const ctx = await requireGym("payments.void", { write: true });
    let clientId = "";
    await db.transaction(async (tx) => {
      const [p] = await tx
        .select()
        .from(payment)
        .where(and(eq(payment.id, d.id), eq(payment.gymId, ctx.gym.id)))
        .for("update");
      if (!p) throw new AppError("not_found");
      if (p.voidedAt) throw new AppError("payment_already_voided");
      if (p.cashSessionId) {
        const [s] = await tx.select({ closedAt: cashSession.closedAt }).from(cashSession).where(eq(cashSession.id, p.cashSessionId));
        // Voiding cash from a closed register would silently change a counted till.
        if (s?.closedAt) throw new AppError("payment_in_closed_register");
      }
      clientId = p.clientId;
      await tx
        .update(payment)
        .set({ voidedAt: new Date(), voidedBy: ctx.user.id, voidReason: d.reason })
        .where(eq(payment.id, p.id));
      await audit(tx, {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "payment.voided",
        entityType: "payment",
        entityId: p.id,
        severity: "critical",
        metadata: { amount: p.amount, receiptNumber: p.receiptNumber, reason: d.reason, receivedBy: p.receivedBy },
      });
    });
    refresh(clientId);
  });
}

/* ------------------------------ Cash register ----------------------------- */

export async function openCashAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(z.object({ openingFloat: money({ emptyAsZero: true }).default(0) }), formData, async (d) => {
    const ctx = await requireGym("cash.use", { write: true });
    await db.transaction(async (tx) => {
      if (await openCashSessionOf(tx, ctx.gym.id, ctx.user.id)) throw new AppError("cash_already_open");
      const [s] = await tx
        .insert(cashSession)
        .values({ gymId: ctx.gym.id, openedBy: ctx.user.id, openingFloat: d.openingFloat })
        .returning({ id: cashSession.id });
      await audit(tx, {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "cash.opened",
        entityType: "cash_session",
        entityId: s.id,
        metadata: { openingFloat: d.openingFloat },
      });
    });
    refresh();
  });
}

export async function closeCashAction(_: ActionResult | null, formData: FormData): Promise<ActionResult<{ difference: number }>> {
  return runAction(z.object({ countedCash: money(), closingNote: optionalText(500) }), formData, async (d) => {
    const ctx = await requireGym("cash.use", { write: true });
    const difference = await db.transaction(async (tx) => {
      const open = await openCashSessionOf(tx, ctx.gym.id, ctx.user.id);
      if (!open) throw new AppError("cash_closed");
      const [s] = await tx.select().from(cashSession).where(eq(cashSession.id, open.id)).for("update");
      const expected = await expectedCashFor(tx, s.id, s.openingFloat);
      const diff = d.countedCash - expected;
      await tx
        .update(cashSession)
        .set({
          closedAt: new Date(),
          closedBy: ctx.user.id,
          expectedCash: expected,
          countedCash: d.countedCash,
          difference: diff,
          closingNote: d.closingNote,
        })
        .where(eq(cashSession.id, s.id));
      await audit(tx, {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "cash.closed",
        entityType: "cash_session",
        entityId: s.id,
        severity: diff === 0 ? "info" : Math.abs(diff) >= 10000 ? "critical" : "warning",
        metadata: { expected, counted: d.countedCash, difference: diff, differenceLabel: formatDh(diff, { sign: true }) },
      });
      return diff;
    });
    refresh();
    return { difference };
  });
}
