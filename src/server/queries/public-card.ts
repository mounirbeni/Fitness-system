import "server-only";
import { cache } from "react";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, type DbOrTx } from "@/db";
import { classBooking, client, gym, gymClass, lead, plan, subscription } from "@/db/schema/app";
import { user } from "@/db/schema/auth";
import { isGymWritable } from "@/lib/billing-state";
import { BOOKING_DAYS, isUpcoming, mayBook, type BookingSub } from "@/lib/booking";
import type { Gym } from "@/lib/context";
import { effectiveGym } from "@/lib/premium";
import { addDays, diffDays, isoWeekday, timeIn, todayIn } from "@/lib/dates";
import { memberCardProps } from "./member-card";

const TOKEN = /^[A-Za-z0-9_-]{20,100}$/;

/** The member behind a card link. The link is as secret as the QR code it shows, and dies with it. */
export const getCardMember = cache(async (token: string) => {
  if (!TOKEN.test(token)) return null;
  const [row] = await db
    .select({
      id: client.id,
      firstName: client.firstName,
      lastName: client.lastName,
      memberNumber: client.memberNumber,
      qrToken: client.qrToken,
      hasEmail: sql<boolean>`${client.email} IS NOT NULL`,
      emailOptOut: client.emailOptOut,
      gym,
    })
    .from(client)
    .innerJoin(gym, eq(gym.id, client.gymId))
    .where(and(eq(client.qrToken, token), isNull(client.archivedAt)));
  return row ? { ...row, gym: effectiveGym(row.gym) } : null;
});

/** Members can only act while the gym itself may record things. */
export const portalWritable = (g: Gym) => g.billingStatus !== "suspended" && isGymWritable(g);

export async function bookingSubs(clientId: string, tx: DbOrTx = db): Promise<BookingSub[]> {
  return tx
    .select({
      status: subscription.status,
      startDate: subscription.startDate,
      endDate: subscription.endDate,
      sessionsLimit: subscription.sessionsLimit,
      sessionsUsed: subscription.sessionsUsed,
      activity: plan.activity,
    })
    .from(subscription)
    .leftJoin(plan, eq(plan.id, subscription.planId))
    .where(eq(subscription.clientId, clientId));
}

/** The coming classes with free places, and where this member stands in each. Never who else is coming. */
async function upcomingClasses(m: { id: string; gym: Gym }, today: string) {
  const now = timeIn(m.gym.timezone);
  const days = Array.from({ length: BOOKING_DAYS }, (_, i) => addDays(today, i));
  const [classes, bookings, subs] = await Promise.all([
    db
      .select({
        id: gymClass.id,
        name: gymClass.name,
        activity: gymClass.activity,
        weekday: gymClass.weekday,
        startTime: gymClass.startTime,
        durationMin: gymClass.durationMin,
        capacity: gymClass.capacity,
        coachName: user.name,
      })
      .from(gymClass)
      .leftJoin(user, eq(user.id, gymClass.coachId))
      .where(and(eq(gymClass.gymId, m.gym.id), isNull(gymClass.archivedAt)))
      .orderBy(asc(gymClass.startTime), asc(gymClass.name)),
    db
      .select({
        classId: classBooking.classId,
        heldOn: classBooking.heldOn,
        booked: sql<number>`(count(*) FILTER (WHERE ${classBooking.status} <> 'waiting'))::int`,
        mine: sql<string | null>`max(${classBooking.status}) FILTER (WHERE ${classBooking.clientId} = ${m.id})`,
      })
      .from(classBooking)
      .where(and(eq(classBooking.gymId, m.gym.id), inArray(classBooking.heldOn, days)))
      .groupBy(classBooking.classId, classBooking.heldOn),
    bookingSubs(m.id),
  ]);
  const at = new Map(bookings.map((b) => [`${b.classId}|${b.heldOn}`, b]));
  return days.flatMap((heldOn) =>
    classes
      .filter((c) => c.weekday === isoWeekday(heldOn) && isUpcoming({ heldOn, startTime: c.startTime }, today, now))
      .map((c) => {
        const b = at.get(`${c.id}|${heldOn}`);
        return {
          id: c.id,
          name: c.name,
          heldOn,
          startTime: c.startTime,
          durationMin: c.durationMin,
          coachName: c.coachName,
          free: c.capacity === null ? null : Math.max(0, c.capacity - (b?.booked ?? 0)),
          mine: b?.mine ? (b.mine === "waiting" ? ("waiting" as const) : ("booked" as const)) : null,
          allowed: mayBook(subs, heldOn, c.activity),
        };
      }),
  );
}

/** What the member sees on their phone: what is printed on the card, and their own bookings. */
export async function getPublicCard(token: string) {
  const member = await getCardMember(token);
  if (!member) return null;
  const today = todayIn(member.gym.timezone);
  const open = member.gym.memberBooking && portalWritable(member.gym);
  const [subs, classes, plans, [request]] = await Promise.all([
    db
      .select({ planName: subscription.planName, startDate: subscription.startDate, endDate: subscription.endDate, status: subscription.status })
      .from(subscription)
      .where(and(eq(subscription.clientId, member.id), eq(subscription.gymId, member.gym.id))),
    open ? upcomingClasses(member, today) : [],
    open
      ? db
          .select({ id: plan.id, name: plan.name })
          .from(plan)
          .where(and(eq(plan.gymId, member.gym.id), eq(plan.active, true)))
          .orderBy(asc(plan.price))
      : [],
    db
      .select({ planName: plan.name, planId: lead.planId })
      .from(lead)
      .leftJoin(plan, eq(plan.id, lead.planId))
      .where(and(eq(lead.clientId, member.id), eq(lead.source, "renewal"), inArray(lead.status, ["new", "contacted", "trial"]))),
  ]);
  const card = await memberCardProps({ gym: member.gym }, member, subs, today, `/c/${token}/logo`);
  const { state, validThru } = card.validity;
  const daysLeft = state === "active" && validThru ? diffDays(today, validThru) : null;
  return {
    gym: { theme: member.gym.theme, brand: member.gym.brand },
    card,
    daysLeft,
    open,
    classes,
    plans,
    // Worth asking once the end is near, or when nothing is running.
    renewal: open && state !== "frozen" && state !== "upcoming" && (daysLeft === null || daysLeft <= 14) ? { requested: !!request, planName: request?.planName ?? null } : null,
    emails: member.gym.autoReminders && member.hasEmail ? !member.emailOptOut : null,
  };
}
