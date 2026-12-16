"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { DURATION_UNITS, plan } from "@/db/schema/app";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { requireGym } from "@/lib/context";
import { AppError } from "@/lib/errors";
import { idSchema, money, optionalActivity, optionalText, optionalTime, requiredText } from "@/lib/validation";

const planSchema = z
  .object({
    id: z
      .string()
      .optional()
      .transform((v) => (v ? v : undefined))
      .pipe(idSchema.optional()),
    name: requiredText(80),
    description: optionalText(300),
    durationValue: z.coerce.number().int().min(1).max(1000),
    durationUnit: z.enum(DURATION_UNITS),
    price: money(),
    sessionsLimit: z
      .string()
      .optional()
      .transform((v) => (v ? Number(v) : undefined))
      .pipe(z.number().int().min(1).max(10000).optional()),
    accessFrom: optionalTime,
    accessTo: optionalTime,
    activity: optionalActivity,
  })
  .refine((d) => !!d.accessFrom === !!d.accessTo, { message: "v:time_window", path: ["accessTo"] });

export async function savePlanAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(planSchema, formData, async ({ id, ...d }) => {
    const ctx = await requireGym("plans.write", { write: true });
    if (d.activity && !ctx.gym.activities.includes(d.activity)) {
      // Only an inactive plan may keep an activity the gym no longer offers.
      const [existing] = id
        ? await db.select({ activity: plan.activity, active: plan.active }).from(plan).where(and(eq(plan.id, id), eq(plan.gymId, ctx.gym.id)))
        : [];
      if (!existing || existing.active || existing.activity !== d.activity) throw new AppError("activity_not_offered");
    }
    const values = {
      activity: d.activity,
      name: d.name,
      description: d.description ?? null,
      durationValue: d.durationValue,
      durationUnit: d.durationUnit,
      price: d.price,
      sessionsLimit: d.sessionsLimit ?? null,
      accessFrom: d.accessFrom ?? null,
      accessTo: d.accessTo ?? null,
    };
    await db.transaction(async (tx) => {
      if (id) {
        const updated = await tx
          .update(plan)
          .set(values)
          .where(and(eq(plan.id, id), eq(plan.gymId, ctx.gym.id)))
          .returning({ id: plan.id });
        if (!updated.length) throw new AppError("not_found");
        await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: "plan.updated", entityType: "plan", entityId: id, metadata: { name: d.name, price: d.price } });
      } else {
        const [row] = await tx.insert(plan).values({ ...values, gymId: ctx.gym.id }).returning({ id: plan.id });
        await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: "plan.created", entityType: "plan", entityId: row.id, metadata: { name: d.name, price: d.price } });
      }
    });
    revalidatePath("/plans");
  });
}

export async function setPlanActiveAction(input: { id: string; active: boolean }): Promise<ActionResult> {
  return runAction(z.object({ id: idSchema, active: z.boolean() }), input, async (d) => {
    const ctx = await requireGym("plans.write", { write: true });
    await db.transaction(async (tx) => {
      const r = await tx
        .update(plan)
        .set({ active: d.active })
        .where(and(eq(plan.id, d.id), eq(plan.gymId, ctx.gym.id)))
        .returning({ id: plan.id, activity: plan.activity });
      if (!r.length) throw new AppError("not_found");
      // Re-activating a plan for an activity the gym dropped would bypass the settings guard.
      if (d.active && r[0].activity && !ctx.gym.activities.includes(r[0].activity)) throw new AppError("activity_not_offered");
      await audit(tx, { gymId: ctx.gym.id, actorId: ctx.user.id, action: d.active ? "plan.activated" : "plan.deactivated", entityType: "plan", entityId: d.id });
    });
    revalidatePath("/plans");
  });
}
