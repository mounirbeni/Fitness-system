"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq, gte, isNull, lte, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { attendance, client, subscription } from "@/db/schema/app";
import { runAction, type ActionResult } from "@/lib/action";
import { requireGym } from "@/lib/context";
import { pickSubscription, type SubBlock } from "@/lib/check-in";
import { diffDays, timeIn, todayIn } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { escapeLike, idSchema, phoneSearchDigits } from "@/lib/validation";

export type CheckInResult = {
  granted: boolean;
  reason?: "no_subscription" | "expired" | "not_started" | "archived" | SubBlock;
  duplicate?: boolean;
  client: {
    id: string;
    name: string;
    memberNumber: number;
    hasPhoto: boolean;
    photoVersion: number;
  };
  subscription?: {
    planName: string;
    endDate: string;
    daysLeft: number;
    sessionsLeft: number | null;
  };
  balanceDue: number;
};

const schema = z.union([
  z.object({ token: z.string().trim().min(10).max(200) }),
  z.object({ clientId: idSchema }),
]);

/** Re-scans within this window don't consume an extra session. */
const DUPLICATE_WINDOW_MIN = 120;

export async function checkInAction(input: { token: string } | { clientId: string }): Promise<ActionResult<CheckInResult>> {
  return runAction(schema, input, async (d) => {
    const ctx = await requireGym("checkin", { write: true });
    const tz = ctx.gym.timezone;
    const today = todayIn(tz);
    const now = timeIn(tz);

    const result = await db.transaction(async (tx) => {
      const where =
        "token" in d
          ? and(eq(client.gymId, ctx.gym.id), eq(client.qrToken, d.token))
          : and(eq(client.gymId, ctx.gym.id), eq(client.id, d.clientId));
      const [c] = await tx
        .select({
          id: client.id,
          firstName: client.firstName,
          lastName: client.lastName,
          memberNumber: client.memberNumber,
          archivedAt: client.archivedAt,
          hasPhoto: sql<boolean>`${client.photo} IS NOT NULL`,
          photoUpdatedAt: client.photoUpdatedAt,
        })
        .from(client)
        .where(where)
        .for("update");
      // Unknown QR codes of other gyms look exactly like unknown codes: no information leak.
      if (!c) throw new AppError("member_not_found");

      // Subscriptions covering today (a paused one counts: its days are given back on resume).
      const candidates = await tx
        .select()
        .from(subscription)
        .where(
          and(
            eq(subscription.gymId, ctx.gym.id),
            eq(subscription.clientId, c.id),
            ne(subscription.status, "canceled"),
            lte(subscription.startDate, today),
            or(gte(subscription.endDate, today), eq(subscription.status, "frozen")),
          ),
        )
        .orderBy(sql`CASE WHEN ${subscription.status} = 'active' THEN 0 ELSE 1 END`, desc(subscription.endDate))
        .for("update");

      const [recent] = await tx
        .select({ subscriptionId: attendance.subscriptionId })
        .from(attendance)
        .where(
          and(
            eq(attendance.clientId, c.id),
            eq(attendance.granted, true),
            gte(attendance.checkedInAt, sql`now() - make_interval(mins => ${DUPLICATE_WINDOW_MIN})`),
          ),
        )
        .orderBy(desc(attendance.checkedInAt))
        .limit(1);

      const picked = pickSubscription(candidates, now, recent?.subscriptionId ?? null);
      const sub = picked?.sub;

      let reason: CheckInResult["reason"];
      if (c.archivedAt) reason = "archived";
      else if (!sub) {
        const [future] = await tx
          .select({ id: subscription.id })
          .from(subscription)
          .where(and(eq(subscription.clientId, c.id), ne(subscription.status, "canceled"), gte(subscription.startDate, today)))
          .limit(1);
        const [past] = await tx
          .select({ id: subscription.id })
          .from(subscription)
          .where(and(eq(subscription.clientId, c.id), ne(subscription.status, "canceled")))
          .limit(1);
        reason = future ? "not_started" : past ? "expired" : "no_subscription";
      } else reason = picked.reason;

      const granted = !reason;
      const duplicate = granted && !!recent;

      if (granted && sub && !duplicate) {
        await tx
          .update(subscription)
          .set({ sessionsUsed: sql`${subscription.sessionsUsed} + 1` })
          .where(eq(subscription.id, sub.id));
        sub.sessionsUsed += 1;
      }

      if (!duplicate) {
        await tx.insert(attendance).values({
          gymId: ctx.gym.id,
          clientId: c.id,
          subscriptionId: sub?.id,
          method: "token" in d ? "qr" : "manual",
          granted,
          denyReason: reason,
          recordedBy: ctx.user.id,
        });
      }

      // Outstanding balance across all non-canceled subscriptions.
      const [bal] = await tx
        .select({
          // Correlated columns are written fully qualified: drizzle renders bare names in single-table selects.
          due: sql<string>`coalesce(sum(greatest("subscription"."price" - coalesce((
            SELECT sum(p.amount) FROM payment p
            WHERE p.subscription_id = "subscription"."id" AND p.voided_at IS NULL
          ), 0), 0)), 0)`,
        })
        .from(subscription)
        .where(and(eq(subscription.clientId, c.id), ne(subscription.status, "canceled"), isNull(subscription.canceledAt)));

      const res: CheckInResult = {
        granted,
        reason,
        duplicate,
        client: {
          id: c.id,
          name: `${c.firstName} ${c.lastName}`,
          memberNumber: c.memberNumber,
          hasPhoto: c.hasPhoto,
          photoVersion: c.photoUpdatedAt?.getTime() ?? 0,
        },
        subscription: sub
          ? {
              planName: sub.planName,
              endDate: sub.endDate,
              daysLeft: Math.max(0, diffDays(today, sub.endDate)),
              sessionsLeft: sub.sessionsLimit === null ? null : Math.max(0, sub.sessionsLimit - sub.sessionsUsed),
            }
          : undefined,
        balanceDue: Number(bal?.due ?? 0),
      };
      return res;
    });

    revalidatePath("/dashboard");
    revalidatePath("/check-in");
    return result;
  });
}

export type QuickClient = { id: string; name: string; memberNumber: number; phone: string | null; hasPhoto: boolean; photoVersion: number };

/** Fast lookup for the manual check-in search box. */
export async function searchClientsAction(input: { q: string }): Promise<ActionResult<QuickClient[]>> {
  return runAction(z.object({ q: z.string().trim().min(1).max(60) }), input, async ({ q }) => {
    const ctx = await requireGym("checkin");
    const phone = phoneSearchDigits(q);
    const number = /^#?\d{1,6}$/.test(q) ? Number(q.replace("#", "")) : null;
    const like = `%${escapeLike(q)}%`;
    const rows = await db
      .select({
        id: client.id,
        firstName: client.firstName,
        lastName: client.lastName,
        memberNumber: client.memberNumber,
        phone: client.phone,
        hasPhoto: sql<boolean>`${client.photo} IS NOT NULL`,
        photoUpdatedAt: client.photoUpdatedAt,
      })
      .from(client)
      .where(
        and(
          eq(client.gymId, ctx.gym.id),
          isNull(client.archivedAt),
          sql`(
            (${client.firstName} || ' ' || ${client.lastName}) ILIKE ${like}
            OR (${client.lastName} || ' ' || ${client.firstName}) ILIKE ${like}
            ${phone ? sql`OR ${client.phone} LIKE ${"%" + phone + "%"}` : sql``}
            ${number !== null ? sql`OR ${client.memberNumber} = ${number}` : sql``}
          )`,
        ),
      )
      // An exact member number comes first.
      .orderBy(sql`(${client.memberNumber} = ${number ?? -1}) DESC`, client.firstName, client.lastName)
      .limit(8);
    return rows.map((r) => ({
      id: r.id,
      name: `${r.firstName} ${r.lastName}`,
      memberNumber: r.memberNumber,
      phone: r.phone,
      hasPhoto: r.hasPhoto,
      photoVersion: r.photoUpdatedAt?.getTime() ?? 0,
    }));
  });
}
