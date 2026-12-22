"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { client, gymCounter, plan, subscription } from "@/db/schema/app";
import { runAction, type ActionResult } from "@/lib/action";
import { audit } from "@/lib/audit";
import { requireGym } from "@/lib/context";
import { periodEnd, todayIn } from "@/lib/dates";
import { IMPORT_BATCH, importKey, plain } from "@/lib/import-members";
import { randomToken } from "@/lib/tokens";
import { optionalEmail, optionalIsoDate, optionalPhone, optionalText, requiredText } from "@/lib/validation";

const rowSchema = z.object({
  firstName: requiredText(60),
  lastName: requiredText(60),
  phone: optionalPhone,
  // Too strict a check here would refuse the whole batch.
  email: optionalEmail.catch(undefined),
  memberNumber: z
    .string()
    .regex(/^[1-9]\d{0,5}$/)
    .optional()
    .transform((v) => (v ? Number(v) : undefined)),
  gender: z.enum(["male", "female"]).optional(),
  birthDate: optionalIsoDate,
  nationalId: optionalText(20),
  address: optionalText(200),
  notes: optionalText(1000),
  planName: optionalText(80),
  startDate: optionalIsoDate,
  endDate: optionalIsoDate,
});

export type ImportResult = { added: number; duplicates: number; subscriptions: number; renumbered: number };

/**
 * Adds one batch of a member list. Someone already registered (same name and phone) is left
 * alone, so the same file can be sent again. Subscriptions come in as already settled: they
 * give access until their end date and create neither a payment nor a debt.
 */
export async function importMembersAction(input: { rows: unknown[] }): Promise<ActionResult<ImportResult>> {
  return runAction(z.object({ rows: z.array(rowSchema).min(1).max(IMPORT_BATCH) }), input, async ({ rows }) => {
    const ctx = await requireGym("clients.import", { write: true });
    const gymId = ctx.gym.id;
    const today = todayIn(ctx.gym.timezone);
    const result = await db.transaction(async (tx) => {
      // Locks the gym's numbering: two imports (or a registration) can't take the same number.
      const [counter] = await tx
        .insert(gymCounter)
        .values({ gymId, key: "member", value: 0 })
        .onConflictDoUpdate({ target: [gymCounter.gymId, gymCounter.key], set: { value: sql`${gymCounter.value}` } })
        .returning({ value: gymCounter.value });
      const existing = await tx.select({ firstName: client.firstName, lastName: client.lastName, phone: client.phone, n: client.memberNumber }).from(client).where(eq(client.gymId, gymId));
      const plans = await tx.select().from(plan).where(eq(plan.gymId, gymId));
      const planOf = new Map(plans.map((p) => [plain(p.name), p]));
      const known = new Set(existing.map(importKey));
      const taken = new Set(existing.map((e) => e.n));
      const res: ImportResult = { added: 0, duplicates: 0, subscriptions: 0, renumbered: 0 };
      let next = counter.value;
      const members: (typeof client.$inferInsert)[] = [];
      const subs: (typeof subscription.$inferInsert)[] = [];
      for (const r of rows) {
        const key = importKey(r);
        if (known.has(key)) {
          res.duplicates++;
          continue;
        }
        known.add(key);
        let memberNumber = r.memberNumber;
        if (!memberNumber || taken.has(memberNumber)) {
          if (memberNumber) res.renumbered++;
          do next++;
          while (taken.has(next));
          memberNumber = next;
        }
        taken.add(memberNumber);
        const id = crypto.randomUUID();
        members.push({
          id,
          gymId,
          memberNumber,
          firstName: r.firstName,
          lastName: r.lastName,
          phone: r.phone,
          email: r.email,
          gender: r.gender,
          birthDate: r.birthDate,
          nationalId: r.nationalId,
          address: r.address,
          notes: r.notes,
          qrToken: randomToken(24),
          createdBy: ctx.user.id,
        });
        const p = r.planName ? planOf.get(plain(r.planName)) : undefined;
        const endDate = r.endDate ?? (p && r.startDate ? periodEnd(r.startDate, p.durationValue, p.durationUnit) : undefined);
        if (endDate) {
          const startDate = r.startDate && r.startDate <= endDate ? r.startDate : endDate < today ? endDate : today;
          subs.push({
            gymId,
            clientId: id,
            planId: p?.id,
            planName: p?.name ?? r.planName ?? "—",
            startDate,
            endDate,
            price: 0,
            accessFrom: p?.accessFrom,
            accessTo: p?.accessTo,
            createdBy: ctx.user.id,
          });
        }
      }
      if (members.length) {
        await tx.insert(client).values(members);
        if (subs.length) await tx.insert(subscription).values(subs);
        // New members are numbered after the highest number brought in.
        const highest = Math.max(next, ...members.map((m) => m.memberNumber));
        await tx.update(gymCounter).set({ value: highest }).where(and(eq(gymCounter.gymId, gymId), eq(gymCounter.key, "member")));
        res.added = members.length;
        res.subscriptions = subs.length;
        await audit(tx, { gymId, actorId: ctx.user.id, action: "client.imported", severity: "warning", metadata: { rows: res.added } });
      }
      return res;
    });
    revalidatePath("/members");
    revalidatePath("/dashboard");
    return result;
  });
}
