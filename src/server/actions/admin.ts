"use server";

import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { gym } from "@/db/schema/app";
import { errorResolution } from "@/db/schema/monitoring";
import { announcement, ANNOUNCEMENT_KINDS, supportMessage, supportTicket } from "@/db/schema/support";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/lib/session";
import { idSchema } from "@/lib/validation";

async function admin() {
  const user = await requireUser();
  if (user.platformRole !== "admin") throw new AppError("forbidden");
  return user;
}

export async function setGymSuspendedAction(input: { id: string; suspended: boolean; reason?: string }): Promise<ActionResult> {
  return runAction(z.object({ id: idSchema, suspended: z.boolean(), reason: z.string().max(300).optional() }), input, async (d) => {
    const user = await admin();
    await db.transaction(async (tx) => {
      const [g] = await tx.select().from(gym).where(eq(gym.id, d.id)).for("update");
      if (!g) throw new AppError("not_found");
      const back = g.currentPeriodEnd && g.currentPeriodEnd > new Date() ? "active" : g.trialEndsAt > new Date() ? "trialing" : "past_due";
      await tx
        .update(gym)
        .set({ billingStatus: d.suspended ? "suspended" : back, suspendedReason: d.suspended ? (d.reason ?? null) : null })
        .where(eq(gym.id, d.id));
      await audit(tx, {
        gymId: d.id,
        actorId: user.id,
        action: d.suspended ? "platform.gym_suspended" : "platform.gym_reactivated",
        entityType: "gym",
        entityId: d.id,
        severity: "critical",
        metadata: { reason: d.reason },
      });
    });
    revalidatePath("/admin");
  });
}

export async function extendTrialAction(input: { id: string; days: number }): Promise<ActionResult> {
  return runAction(z.object({ id: idSchema, days: z.number().int().min(1).max(90) }), input, async (d) => {
    const user = await admin();
    await db.transaction(async (tx) => {
      const r = await tx
        .update(gym)
        .set({
          trialEndsAt: sql`greatest(${gym.trialEndsAt}, now()) + make_interval(days => ${d.days})`,
          billingStatus: sql`CASE WHEN ${gym.billingStatus} IN ('trialing','past_due','canceled') THEN 'trialing' ELSE ${gym.billingStatus} END`,
        })
        .where(eq(gym.id, d.id))
        .returning({ id: gym.id });
      if (!r.length) throw new AppError("not_found");
      await audit(tx, { gymId: d.id, actorId: user.id, action: "platform.trial_extended", entityType: "gym", entityId: d.id, metadata: { days: d.days } });
    });
    revalidatePath("/admin");
  });
}

export async function resolveErrorGroupAction(input: { fingerprint: string; resolved: boolean }): Promise<ActionResult> {
  return runAction(z.object({ fingerprint: z.string().regex(/^[0-9a-f]{16}$/), resolved: z.boolean() }), input, async (d) => {
    const user = await admin();
    if (d.resolved) {
      await db
        .insert(errorResolution)
        .values({ fingerprint: d.fingerprint, resolvedBy: user.id })
        .onConflictDoUpdate({ target: errorResolution.fingerprint, set: { resolvedAt: sql`now()`, resolvedBy: user.id } });
    } else {
      await db.delete(errorResolution).where(eq(errorResolution.fingerprint, d.fingerprint));
    }
    revalidatePath("/admin/errors", "layout");
  });
}

/* ---------------- Support & announcements (platform → gyms) ---------------- */

const messageBody = z.string().trim().min(2, "v:too_small").max(5000);

export async function adminReplyTicketAction(input: { ticketId: string; body: string }): Promise<ActionResult> {
  return runAction(z.object({ ticketId: z.string().uuid(), body: messageBody }), input, async (d) => {
    const user = await admin();
    await db.transaction(async (tx) => {
      const [t] = await tx.select({ id: supportTicket.id, gymId: supportTicket.gymId }).from(supportTicket).where(eq(supportTicket.id, d.ticketId)).for("update");
      if (!t) throw new AppError("not_found");
      await tx.insert(supportMessage).values({ ticketId: t.id, authorId: user.id, fromPlatform: true, body: d.body });
      await tx.update(supportTicket).set({ status: "answered", adminUnread: false, gymUnread: true, lastMessageAt: sql`now()` }).where(eq(supportTicket.id, t.id));
      await audit(tx, { gymId: t.gymId, actorId: user.id, action: "platform.support_replied", entityType: "support_ticket", entityId: t.id });
    });
    revalidatePath("/admin/support", "layout");
  });
}

export async function setTicketStatusAction(input: { ticketId: string; status: "open" | "closed" }): Promise<ActionResult> {
  return runAction(z.object({ ticketId: z.string().uuid(), status: z.enum(["open", "closed"]) }), input, async (d) => {
    await admin();
    const r = await db.update(supportTicket).set({ status: d.status, adminUnread: false }).where(eq(supportTicket.id, d.ticketId)).returning({ id: supportTicket.id });
    if (!r.length) throw new AppError("not_found");
    revalidatePath("/admin/support", "layout");
  });
}

/** Opening a ticket in the admin marks it read. */
export async function markTicketReadByAdmin(ticketId: string) {
  await admin();
  await db.update(supportTicket).set({ adminUnread: false }).where(eq(supportTicket.id, ticketId));
}

export async function createAnnouncementAction(_: ActionResult | null, input: FormData): Promise<ActionResult> {
  return runAction(
    z.object({
      title: z.string().trim().min(3, "v:too_small").max(120),
      body: messageBody,
      kind: z.enum(ANNOUNCEMENT_KINDS),
      target: z.union([z.literal("all"), idSchema]),
    }),
    input,
    async (d) => {
      const user = await admin();
      const targetGymId = d.target === "all" ? null : d.target;
      if (targetGymId) {
        const [g] = await db.select({ id: gym.id }).from(gym).where(eq(gym.id, targetGymId));
        if (!g) throw new AppError("not_found");
      }
      await db.transaction(async (tx) => {
        const [a] = await tx.insert(announcement).values({ title: d.title, body: d.body, kind: d.kind, targetGymId, createdBy: user.id }).returning({ id: announcement.id });
        await audit(tx, { gymId: targetGymId, actorId: user.id, action: "platform.announcement_sent", entityType: "announcement", entityId: a.id, metadata: { kind: d.kind, audience: targetGymId ? "gym" : "all" } });
      });
      revalidatePath("/admin/announcements");
      revalidatePath("/", "layout");
    },
  );
}

export async function archiveAnnouncementAction(input: { id: string; archived: boolean }): Promise<ActionResult> {
  return runAction(z.object({ id: z.string().uuid(), archived: z.boolean() }), input, async (d) => {
    await admin();
    const r = await db
      .update(announcement)
      .set({ archivedAt: d.archived ? sql`now()` : null })
      .where(eq(announcement.id, d.id))
      .returning({ id: announcement.id });
    if (!r.length) throw new AppError("not_found");
    revalidatePath("/admin/announcements");
    revalidatePath("/", "layout");
  });
}
