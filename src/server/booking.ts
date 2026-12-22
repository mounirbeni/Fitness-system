import "server-only";
import { after } from "next/server";
import { and, asc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { db, type Tx } from "@/db";
import { classBooking, client, gymClass } from "@/db/schema/app";
import type { Gym } from "@/lib/context";
import { isoWeekday, timeIn, todayIn } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { reportError } from "@/lib/error-report";
import { isUpcoming } from "@/lib/booking";
import { sendSpotMails } from "./member-mail";

/** Locks the class, so two people registering at once can't exceed the capacity. */
export async function lockOccurrence(tx: Tx, gymId: string, d: { classId: string; heldOn: string }) {
  const [c] = await tx
    .select()
    .from(gymClass)
    .where(and(eq(gymClass.id, d.classId), eq(gymClass.gymId, gymId), isNull(gymClass.archivedAt)))
    .for("update");
  if (!c) throw new AppError("not_found");
  if (isoWeekday(d.heldOn) !== c.weekday) throw new AppError("class_wrong_day");
  const [{ n }] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(classBooking)
    .where(and(eq(classBooking.classId, c.id), eq(classBooking.heldOn, d.heldOn), ne(classBooking.status, "waiting")));
  return { ...c, free: c.capacity === null ? Infinity : c.capacity - n };
}

export type Promoted = { clientId: string; className: string; heldOn: string; startTime: string };

/** Gives the free places of a class that hasn't started to the first people waiting. */
export async function fillFreeSpots(tx: Tx, gym: Pick<Gym, "id" | "timezone">, classId: string, heldOn: string): Promise<Promoted[]> {
  const [known] = await tx
    .select({ weekday: gymClass.weekday })
    .from(gymClass)
    .where(and(eq(gymClass.id, classId), isNull(gymClass.archivedAt)));
  if (!known || known.weekday !== isoWeekday(heldOn)) return [];
  const c = await lockOccurrence(tx, gym.id, { classId, heldOn });
  if (c.free <= 0 || !isUpcoming({ heldOn, startTime: c.startTime }, todayIn(gym.timezone), timeIn(gym.timezone))) return [];
  const next = await tx
    .select({ id: classBooking.id, clientId: classBooking.clientId })
    .from(classBooking)
    .where(and(eq(classBooking.classId, classId), eq(classBooking.heldOn, heldOn), eq(classBooking.status, "waiting")))
    .orderBy(asc(classBooking.createdAt), asc(classBooking.id))
    .limit(c.free === Infinity ? 1000 : c.free);
  if (!next.length) return [];
  await tx
    .update(classBooking)
    .set({ status: "booked" })
    .where(inArray(classBooking.id, next.map((n) => n.id)));
  return next.map((n) => ({ clientId: n.clientId, className: c.name, heldOn, startTime: c.startTime }));
}

/** Tells people who got a place from the waiting list, once the response is out. */
export function notifySpots(gym: Gym, promoted: Promoted[]) {
  if (!gym.autoReminders || !promoted.length) return;
  after(async () => {
    try {
      const people = await db
        .select({ id: client.id, firstName: client.firstName, email: client.email, qrToken: client.qrToken })
        .from(client)
        .where(and(eq(client.gymId, gym.id), eq(client.emailOptOut, false), inArray(client.id, promoted.map((p) => p.clientId))));
      const byId = new Map(people.map((p) => [p.id, p]));
      await sendSpotMails(
        gym,
        promoted.flatMap((p) => {
          const to = byId.get(p.clientId);
          return to?.email ? [{ ...p, firstName: to.firstName, email: to.email, qrToken: to.qrToken }] : [];
        }),
      );
    } catch (e) {
      await reportError(e, { source: "action", gymId: gym.id, context: { mail: "spot" } });
    }
  });
}
