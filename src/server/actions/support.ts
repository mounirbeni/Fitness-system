"use server";

import { revalidatePath } from "next/cache";
import { and, count, eq, gt, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { announcement, announcementRead, supportMessage, supportTicket, TICKET_CATEGORIES } from "@/db/schema/support";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { requireGym } from "@/lib/context";
import { AppError } from "@/lib/errors";

const body = z.string().trim().min(3, "v:too_small").max(5000);

/**
 * Gym → platform. Allowed in read-only mode on purpose: an expired gym must
 * still be able to reach us (often about billing).
 */
export async function createTicketAction(_: ActionResult<{ id: string }> | null, input: FormData): Promise<ActionResult<{ id: string }>> {
  return runAction(
    z.object({ category: z.enum(TICKET_CATEGORIES), subject: z.string().trim().min(3, "v:too_small").max(150), body }),
    input,
    async (d) => {
      const ctx = await requireGym("support.use");
      const [{ recent }] = await db
        .select({ recent: count() })
        .from(supportTicket)
        .where(and(eq(supportTicket.gymId, ctx.gym.id), gt(supportTicket.createdAt, sql`now() - interval '1 day'`)));
      if (recent >= 10) throw new AppError("rate_limited");
      const id = await db.transaction(async (tx) => {
        const [t] = await tx
          .insert(supportTicket)
          .values({ gymId: ctx.gym.id, createdBy: ctx.user.id, category: d.category, subject: d.subject })
          .returning({ id: supportTicket.id });
        await tx.insert(supportMessage).values({ ticketId: t.id, authorId: ctx.user.id, body: d.body });
        await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: "support.ticket_created", entityType: "support_ticket", entityId: t.id, metadata: { category: d.category } });
        return t.id;
      });
      revalidatePath("/support");
      return { id };
    },
  );
}

export async function replyTicketAction(input: { ticketId: string; body: string }): Promise<ActionResult> {
  return runAction(z.object({ ticketId: z.string().uuid(), body }), input, async (d) => {
    const ctx = await requireGym("support.use");
    const [{ recent }] = await db
      .select({ recent: count() })
      .from(supportMessage)
      .innerJoin(supportTicket, eq(supportTicket.id, supportMessage.ticketId))
      .where(and(eq(supportTicket.gymId, ctx.gym.id), eq(supportMessage.fromPlatform, false), gt(supportMessage.createdAt, sql`now() - interval '1 hour'`)));
    if (recent >= 60) throw new AppError("rate_limited");
    await db.transaction(async (tx) => {
      const [t] = await tx
        .select({ id: supportTicket.id })
        .from(supportTicket)
        .where(and(eq(supportTicket.id, d.ticketId), eq(supportTicket.gymId, ctx.gym.id)))
        .for("update");
      if (!t) throw new AppError("not_found");
      await tx.insert(supportMessage).values({ ticketId: t.id, authorId: ctx.user.id, body: d.body });
      // A reply reopens a closed conversation.
      await tx.update(supportTicket).set({ status: "open", adminUnread: true, gymUnread: false, lastMessageAt: sql`now()` }).where(eq(supportTicket.id, t.id));
    });
    revalidatePath(`/support/${d.ticketId}`);
  });
}

/** Marks announcements as read for the current user (when the bell is opened or a banner dismissed). */
export async function markAnnouncementsReadAction(input: { ids: string[] }): Promise<ActionResult> {
  return runAction(z.object({ ids: z.array(z.string().uuid()).min(1).max(50) }), input, async (d) => {
    const ctx = await requireGym();
    // Only announcements this gym can see.
    const visible = await db
      .select({ id: announcement.id })
      .from(announcement)
      .where(and(inArray(announcement.id, d.ids), sql`(${announcement.targetGymId} IS NULL OR ${announcement.targetGymId} = ${ctx.gym.id})`));
    if (!visible.length) return;
    await db
      .insert(announcementRead)
      .values(visible.map((v) => ({ announcementId: v.id, userId: ctx.user.id, gymId: ctx.gym.id })))
      .onConflictDoNothing();
    revalidatePath("/", "layout");
  });
}
