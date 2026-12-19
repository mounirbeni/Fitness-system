"use server";

import { revalidatePath } from "next/cache";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { gym } from "@/db/schema/app";
import { errorResolution } from "@/db/schema/monitoring";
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
