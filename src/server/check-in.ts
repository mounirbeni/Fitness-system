import "server-only";
import { and, desc, eq, gte, isNull, lte, ne, or, sql, type SQL } from "drizzle-orm";
import type { Tx } from "@/db";
import { attendance, client, subscription, type EntryMethod } from "@/db/schema/app";
import { pickSubscription, type SubBlock } from "@/lib/check-in";
import type { Gym } from "@/lib/context";
import { diffDays, timeIn, todayIn } from "@/lib/dates";
import { AppError } from "@/lib/errors";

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

/** Re-scans within this window don't consume an extra session. */
export const DUPLICATE_WINDOW_MIN = 120;

export type Entry = {
  /** Identifies the member; always combined with the gym id here. */
  where: SQL;
  method: EntryMethod;
  /** When the member entered (terminals may report late). Default: now. */
  at?: Date;
  recordedBy?: string;
  deviceId?: string;
};

/** Decides and records one entry, whatever its source (QR, desk, face or fingerprint terminal). */
export async function checkInTx(tx: Tx, gym: Pick<Gym, "id" | "timezone">, entry: Entry): Promise<CheckInResult> {
  const at = entry.at ?? new Date();
  const today = todayIn(gym.timezone, at);
  const now = timeIn(gym.timezone, at);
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
    .where(and(eq(client.gymId, gym.id), entry.where))
    .for("update");
  // Unknown QR codes of other gyms look exactly like unknown codes: no information leak.
  if (!c) throw new AppError("member_not_found");

  // Subscriptions covering today (a paused one counts: its days are given back on resume).
  const candidates = await tx
    .select()
    .from(subscription)
    .where(
      and(
        eq(subscription.gymId, gym.id),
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
        gte(attendance.checkedInAt, new Date(at.getTime() - DUPLICATE_WINDOW_MIN * 60_000)),
        lte(attendance.checkedInAt, new Date(at.getTime() + DUPLICATE_WINDOW_MIN * 60_000)),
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
      .where(and(eq(subscription.gymId, gym.id), eq(subscription.clientId, c.id), ne(subscription.status, "canceled"), gte(subscription.startDate, today)))
      .limit(1);
    const [past] = await tx
      .select({ id: subscription.id })
      .from(subscription)
      .where(and(eq(subscription.gymId, gym.id), eq(subscription.clientId, c.id), ne(subscription.status, "canceled")))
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

  // Terminals retry until they get an answer: the same refusal is logged once.
  const [repeated] =
    !granted && entry.deviceId
      ? await tx
          .select({ id: attendance.id })
          .from(attendance)
          .where(
            and(
              eq(attendance.clientId, c.id),
              eq(attendance.deviceId, entry.deviceId),
              eq(attendance.granted, false),
              gte(attendance.checkedInAt, new Date(at.getTime() - 60_000)),
              lte(attendance.checkedInAt, new Date(at.getTime() + 60_000)),
            ),
          )
          .limit(1)
      : [];

  if (!duplicate && !repeated) {
    await tx.insert(attendance).values({
      gymId: gym.id,
      clientId: c.id,
      subscriptionId: sub?.id,
      method: entry.method,
      checkedInAt: at,
      deviceId: entry.deviceId,
      granted,
      denyReason: reason,
      recordedBy: entry.recordedBy,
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
    .where(and(eq(subscription.gymId, gym.id), eq(subscription.clientId, c.id), ne(subscription.status, "canceled"), isNull(subscription.canceledAt)));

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
}
