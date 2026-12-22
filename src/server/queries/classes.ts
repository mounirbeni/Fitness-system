import "server-only";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import { classBooking, client, gymClass, staffMember } from "@/db/schema/app";
import type { GymContext } from "@/lib/context";
import { addDays } from "@/lib/dates";

const classFields = {
  id: gymClass.id,
  name: gymClass.name,
  activity: gymClass.activity,
  coachId: gymClass.coachId,
  coachName: user.name,
  weekday: gymClass.weekday,
  startTime: gymClass.startTime,
  durationMin: gymClass.durationMin,
  capacity: gymClass.capacity,
};

/** Timetable of the week starting on `monday`, with how many are registered and came. */
export async function listWeek(ctx: GymContext, monday: string) {
  const day = sql`(${monday}::date + "gym_class"."weekday" - 1)`;
  const count = (extra: ReturnType<typeof sql>) =>
    sql<number>`(SELECT count(*)::int FROM class_booking b WHERE b.class_id = "gym_class"."id" AND b.held_on = ${day} ${extra})`;
  const rows = await db
    .select({ ...classFields, booked: count(sql`AND b.status <> 'waiting'`), present: count(sql`AND b.status = 'present'`) })
    .from(gymClass)
    .leftJoin(user, eq(user.id, gymClass.coachId))
    .where(and(eq(gymClass.gymId, ctx.gym.id), isNull(gymClass.archivedAt)))
    .orderBy(asc(gymClass.weekday), asc(gymClass.startTime), asc(gymClass.name));
  return rows.map((r) => ({ ...r, heldOn: addDays(monday, r.weekday - 1) }));
}
export type WeekClass = Awaited<ReturnType<typeof listWeek>>[number];

export async function getClass(ctx: GymContext, id: string) {
  const [row] = await db
    .select(classFields)
    .from(gymClass)
    .leftJoin(user, eq(user.id, gymClass.coachId))
    .where(and(eq(gymClass.id, id), eq(gymClass.gymId, ctx.gym.id), isNull(gymClass.archivedAt)));
  return row ?? null;
}

export async function listRoster(ctx: GymContext, classId: string, heldOn: string) {
  return db
    .select({
      id: classBooking.id,
      status: classBooking.status,
      clientId: client.id,
      name: sql<string>`${client.firstName} || ' ' || ${client.lastName}`,
      memberNumber: client.memberNumber,
      hasPhoto: sql<boolean>`${client.photo} IS NOT NULL`,
      photoVersion: sql<number>`coalesce(extract(epoch from ${client.photoUpdatedAt})::bigint, 0)`,
      validSub: sql<boolean>`EXISTS (SELECT 1 FROM subscription s WHERE s.gym_id = ${ctx.gym.id} AND s.client_id = "client"."id" AND s.status = 'active' AND ${heldOn}::date BETWEEN s.start_date AND s.end_date)`,
    })
    .from(classBooking)
    .innerJoin(client, eq(client.id, classBooking.clientId))
    .where(and(eq(classBooking.gymId, ctx.gym.id), eq(classBooking.classId, classId), eq(classBooking.heldOn, heldOn)))
    .orderBy(sql`(${classBooking.status} = 'waiting')`, sql`CASE WHEN ${classBooking.status} = 'waiting' THEN ${classBooking.createdAt} END`, asc(client.firstName), asc(client.lastName));
}

/** People who can be set as coach: any active team member. */
export async function listCoaches(ctx: GymContext) {
  return db
    .select({ id: user.id, name: user.name })
    .from(staffMember)
    .innerJoin(user, eq(user.id, staffMember.userId))
    .where(and(eq(staffMember.gymId, ctx.gym.id), eq(staffMember.active, true)))
    .orderBy(sql`(${staffMember.role} = 'coach') DESC`, asc(user.name));
}
