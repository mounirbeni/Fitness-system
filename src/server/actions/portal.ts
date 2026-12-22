"use server";

import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { classBooking, client, lead, plan } from "@/db/schema/app";
import { runAction, type ActionResult } from "@/lib/action";
import { isUpcoming, mayBook } from "@/lib/booking";
import { addDays, timeIn, todayIn } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { hitRateLimit } from "@/lib/rate-limit";
import { idSchema, isoDate } from "@/lib/validation";
import { BOOKING_DAYS } from "@/lib/booking";
import { fillFreeSpots, lockOccurrence, notifySpots } from "../booking";
import { bookingSubs, getCardMember, portalWritable } from "../queries/public-card";

/**
 * Actions of the member's own page. There is no session: the secret link is the key, exactly like
 * the QR code. The member and gym always come from it, never from the other inputs.
 */
const token = z.string().max(100);

async function requireMember(key: string, opts: { booking?: boolean } = {}) {
  const m = await getCardMember(key);
  if (!m) throw new AppError("not_found");
  if (!portalWritable(m.gym) || (opts.booking && !m.gym.memberBooking)) throw new AppError("portal_closed");
  await hitRateLimit("portal", m.id, { max: 30, windowSec: 300 });
  return m;
}

const occurrence = z.object({ token, classId: idSchema, heldOn: isoDate });

/** Books a place, or joins the waiting list when the class is full. */
export async function portalBookAction(input: { token: string; classId: string; heldOn: string }): Promise<ActionResult<{ waiting: boolean }>> {
  return runAction(occurrence, input, async (d) => {
    const m = await requireMember(d.token, { booking: true });
    const today = todayIn(m.gym.timezone);
    const waiting = await db.transaction(async (tx) => {
      const c = await lockOccurrence(tx, m.gym.id, d);
      if (d.heldOn > addDays(today, BOOKING_DAYS - 1) || !isUpcoming({ heldOn: d.heldOn, startTime: c.startTime }, today, timeIn(m.gym.timezone))) throw new AppError("class_not_open");
      if (!mayBook(await bookingSubs(m.id, tx), d.heldOn, c.activity)) throw new AppError("booking_needs_subscription");
      const status = c.free > 0 ? ("booked" as const) : ("waiting" as const);
      await tx.insert(classBooking).values({ gymId: m.gym.id, classId: c.id, clientId: m.id, heldOn: d.heldOn, status }).onConflictDoNothing();
      return status === "waiting";
    });
    revalidatePath(`/c/${d.token}`);
    revalidatePath("/classes", "layout");
    return { waiting };
  });
}

export async function portalCancelAction(input: { token: string; classId: string; heldOn: string }): Promise<ActionResult> {
  return runAction(occurrence, input, async (d) => {
    const m = await requireMember(d.token, { booking: true });
    const promoted = await db.transaction(async (tx) => {
      const c = await lockOccurrence(tx, m.gym.id, d);
      if (!isUpcoming({ heldOn: d.heldOn, startTime: c.startTime }, todayIn(m.gym.timezone), timeIn(m.gym.timezone))) throw new AppError("class_not_open");
      await tx.delete(classBooking).where(and(eq(classBooking.classId, c.id), eq(classBooking.heldOn, d.heldOn), eq(classBooking.clientId, m.id)));
      return fillFreeSpots(tx, m.gym, c.id, d.heldOn);
    });
    notifySpots(m.gym, promoted);
    revalidatePath(`/c/${d.token}`);
    revalidatePath("/classes", "layout");
  });
}

/** Leaves a renewal request for the desk. Asking again only changes the plan wanted. */
export async function portalRenewAction(input: { token: string; planId?: string }): Promise<ActionResult> {
  return runAction(z.object({ token, planId: z.union([idSchema, z.literal("")]).optional() }), input, async (d) => {
    const m = await requireMember(d.token, { booking: true });
    let planId: string | null = null;
    if (d.planId) {
      const [p] = await db.select({ id: plan.id }).from(plan).where(and(eq(plan.id, d.planId), eq(plan.gymId, m.gym.id), eq(plan.active, true)));
      if (!p) throw new AppError("plan_unavailable");
      planId = p.id;
    }
    await db.transaction(async (tx) => {
      const [c] = await tx
        .select({ phone: client.phone })
        .from(client)
        .where(and(eq(client.id, m.id), isNull(client.archivedAt)))
        .for("update");
      if (!c) throw new AppError("not_found");
      const mine = await tx.select({ id: lead.id, status: lead.status }).from(lead).where(and(eq(lead.clientId, m.id), eq(lead.source, "renewal")));
      const open = mine.find((l) => l.status !== "won" && l.status !== "lost");
      if (open) await tx.update(lead).set({ planId }).where(eq(lead.id, open.id));
      else await tx.insert(lead).values({ gymId: m.gym.id, clientId: m.id, planId, source: "renewal", name: `${m.firstName} ${m.lastName}`, phone: c.phone });
    });
    revalidatePath(`/c/${d.token}`);
    revalidatePath("/prospects");
  });
}

/** Lets the member stop, or accept again, the gym's automatic emails. */
export async function portalEmailsAction(input: { token: string; on: boolean }): Promise<ActionResult> {
  return runAction(z.object({ token, on: z.boolean() }), input, async (d) => {
    const m = await getCardMember(d.token);
    if (!m) throw new AppError("not_found");
    await hitRateLimit("portal", m.id, { max: 30, windowSec: 300 });
    await db.update(client).set({ emailOptOut: !d.on }).where(eq(client.id, m.id));
    revalidatePath(`/c/${d.token}`);
  });
}
