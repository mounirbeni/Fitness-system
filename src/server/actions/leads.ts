"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { lead, LEAD_STATUSES, plan } from "@/db/schema/app";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { requireGym } from "@/lib/context";
import { AppError } from "@/lib/errors";
import { idSchema, optionalIsoDate, optionalPhone, optionalText, requiredText } from "@/lib/validation";

const optionalId = z
  .string()
  .optional()
  .transform((v) => (v ? v : undefined))
  .pipe(idSchema.optional());

const schema = z.object({
  id: optionalId,
  name: requiredText(120),
  phone: optionalPhone,
  planId: optionalId,
  followUpOn: optionalIsoDate,
  notes: optionalText(1000),
});

export async function saveLeadAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(schema, formData, async ({ id, ...d }) => {
    const ctx = await requireGym("leads.manage", { write: true });
    if (d.planId) {
      const [p] = await db.select({ id: plan.id }).from(plan).where(and(eq(plan.id, d.planId), eq(plan.gymId, ctx.gym.id)));
      if (!p) throw new AppError("not_found");
    }
    const values = { name: d.name, phone: d.phone ?? null, planId: d.planId ?? null, followUpOn: d.followUpOn ?? null, notes: d.notes ?? null };
    const [row] = id
      ? await db
          .update(lead)
          .set(values)
          .where(and(eq(lead.id, id), eq(lead.gymId, ctx.gym.id)))
          .returning({ id: lead.id })
      : await db
          .insert(lead)
          .values({ ...values, gymId: ctx.gym.id, createdBy: ctx.user.id })
          .returning({ id: lead.id });
    if (!row) throw new AppError("not_found");
    revalidatePath("/prospects");
  });
}

export async function setLeadStatusAction(input: { id: string; status: string }): Promise<ActionResult> {
  return runAction(z.object({ id: idSchema, status: z.enum(LEAD_STATUSES) }), input, async (d) => {
    const ctx = await requireGym("leads.manage", { write: true });
    await db.transaction(async (tx) => {
      const [cur] = await tx
        .select()
        .from(lead)
        .where(and(eq(lead.id, d.id), eq(lead.gymId, ctx.gym.id)))
        .for("update");
      if (!cur) throw new AppError("not_found");
      const closed = (s: string) => s === "won" || s === "lost";
      if (cur.source === "renewal" && closed(cur.status) && !closed(d.status)) {
        // The member may have asked again since: one open request at a time.
        const open = await tx.select({ status: lead.status }).from(lead).where(and(eq(lead.clientId, cur.clientId!), eq(lead.source, "renewal")));
        if (open.some((o) => !closed(o.status))) throw new AppError("lead_reopened");
      }
      await tx.update(lead).set({ status: d.status }).where(eq(lead.id, d.id));
    });
    revalidatePath("/prospects");
  });
}

export async function deleteLeadAction(input: { id: string }): Promise<ActionResult> {
  return runAction(z.object({ id: idSchema }), input, async (d) => {
    const ctx = await requireGym("leads.manage", { write: true });
    await db.transaction(async (tx) => {
      const [row] = await tx
        .delete(lead)
        .where(and(eq(lead.id, d.id), eq(lead.gymId, ctx.gym.id)))
        .returning({ name: lead.name });
      if (!row) throw new AppError("not_found");
      await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: "lead.deleted", entityType: "lead", entityId: d.id, metadata: { name: row.name } });
    });
    revalidatePath("/prospects");
  });
}
