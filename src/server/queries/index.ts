import "server-only";
import type { ActivityId } from "@/lib/activities";
import { and, asc, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import {
  attendance,
  auditLog,
  cashSession,
  client,
  payment,
  plan,
  staffInvitation,
  staffMember,
  subscription,
} from "@/db/schema/app";
import { addDays, startOfDayUtc, todayIn } from "@/lib/dates";
import type { GymContext } from "@/lib/context";

export type ClientStatus = "active" | "expiring" | "expired" | "frozen" | "upcoming" | "none" | "archived";

/** SQL: amount still due on a subscription row (aliased `s`). */
const dueOf = (subAlias: string) => sql.raw(`greatest(${subAlias}.price - coalesce((
  SELECT sum(p.amount) FROM payment p WHERE p.subscription_id = ${subAlias}.id AND p.voided_at IS NULL
), 0), 0)`);

/* -------------------------------------------------------------------------- */
/* Members list                                                               */
/* -------------------------------------------------------------------------- */

export type ClientRow = {
  id: string;
  memberNumber: number;
  firstName: string;
  lastName: string;
  phone: string | null;
  hasPhoto: boolean;
  photoVersion: number;
  status: ClientStatus;
  planName: string | null;
  endDate: string | null;
  balance: number;
  lastVisit: Date | null;
};

export async function listClients(
  ctx: GymContext,
  opts: { q?: string; filter?: string; activity?: ActivityId | null; page?: number; pageSize?: number },
): Promise<{ rows: ClientRow[]; total: number }> {
  const today = todayIn(ctx.gym.timezone);
  const soon = addDays(today, 7);
  const pageSize = Math.min(Math.max(opts.pageSize ?? 25, 1), 100);
  const page = Math.max(opts.page ?? 1, 1);
  const q = (opts.q ?? "").trim().slice(0, 80);

  const digits = q.replace(/[^\d+]/g, "");
  const phoneClause = digits.length >= 3 ? sql`OR c.phone LIKE ${"%" + digits + "%"}` : sql``;
  const search = q
    ? sql`AND (
        (c.first_name || ' ' || c.last_name) ILIKE ${"%" + q + "%"}
        OR (c.last_name || ' ' || c.first_name) ILIKE ${"%" + q + "%"}
        ${phoneClause}
        OR c.member_number::text = ${q}
        OR c.national_id ILIKE ${q}
      )`
    : sql``;

  const statusExpr = sql`CASE
    WHEN c.archived_at IS NOT NULL THEN 'archived'
    WHEN cur.id IS NULL THEN 'none'
    WHEN cur.status = 'frozen' THEN 'frozen'
    WHEN cur.start_date > ${today}::date THEN 'upcoming'
    WHEN cur.end_date < ${today}::date THEN 'expired'
    WHEN cur.end_date <= ${soon}::date THEN 'expiring'
    ELSE 'active' END`;

  const filters: Record<string, ReturnType<typeof sql>> = {
    active: sql`AND status IN ('active','expiring')`,
    expiring: sql`AND status = 'expiring'`,
    expired: sql`AND status IN ('expired','none')`,
    frozen: sql`AND status = 'frozen'`,
    debt: sql`AND balance > 0`,
    archived: sql`AND status = 'archived'`,
  };
  const filter = filters[opts.filter ?? ""] ?? sql`AND status <> 'archived'`;

  // Members with a current or upcoming subscription in this activity.
  const activityClause = opts.activity
    ? sql`AND EXISTS (
        SELECT 1 FROM subscription s JOIN plan p ON p.id = s.plan_id
        WHERE s.client_id = c.id AND s.gym_id = ${ctx.gym.id} AND s.status <> 'canceled'
          AND s.end_date >= ${today}::date AND p.activity = ${opts.activity}
      )`
    : sql``;

  const base = sql`
    WITH rows AS (
      SELECT c.id, c.member_number, c.first_name, c.last_name, c.phone,
        (c.photo IS NOT NULL) AS has_photo,
        coalesce(extract(epoch from c.photo_updated_at)::bigint, 0) AS photo_version,
        ${statusExpr} AS status,
        cur.plan_name, cur.end_date::text AS end_date,
        coalesce((SELECT sum(${dueOf("s")}) FROM subscription s WHERE s.client_id = c.id AND s.status <> 'canceled'), 0)::bigint AS balance,
        (SELECT max(a.checked_in_at) FROM attendance a WHERE a.client_id = c.id AND a.granted) AS last_visit,
        c.created_at
      FROM client c
      LEFT JOIN LATERAL (
        SELECT s.* FROM subscription s
        WHERE s.client_id = c.id AND s.status <> 'canceled'
        ORDER BY (s.start_date <= ${today}::date AND s.end_date >= ${today}::date) DESC, s.end_date DESC
        LIMIT 1
      ) cur ON true
      WHERE c.gym_id = ${ctx.gym.id} ${search} ${activityClause}
    )
    SELECT *, count(*) OVER() AS total FROM rows WHERE true ${filter}
    ORDER BY created_at DESC
    LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`;

  const res = await db.execute<Record<string, unknown>>(base);
  const rows = res.rows.map((r) => ({
    id: r.id as string,
    memberNumber: Number(r.member_number),
    firstName: r.first_name as string,
    lastName: r.last_name as string,
    phone: (r.phone as string) ?? null,
    hasPhoto: Boolean(r.has_photo),
    photoVersion: Number(r.photo_version),
    status: r.status as ClientStatus,
    planName: (r.plan_name as string) ?? null,
    endDate: (r.end_date as string) ?? null,
    balance: Number(r.balance),
    lastVisit: r.last_visit ? new Date(r.last_visit as string) : null,
  }));
  return { rows, total: res.rows.length ? Number(res.rows[0].total) : 0 };
}

/* -------------------------------------------------------------------------- */
/* Member detail                                                              */
/* -------------------------------------------------------------------------- */

export async function getClientDetail(ctx: GymContext, id: string) {
  const [c] = await db
    .select({
      id: client.id,
      memberNumber: client.memberNumber,
      firstName: client.firstName,
      lastName: client.lastName,
      gender: client.gender,
      phone: client.phone,
      email: client.email,
      birthDate: client.birthDate,
      nationalId: client.nationalId,
      address: client.address,
      emergencyName: client.emergencyName,
      emergencyPhone: client.emergencyPhone,
      medicalNotes: client.medicalNotes,
      notes: client.notes,
      qrToken: client.qrToken,
      archivedAt: client.archivedAt,
      createdAt: client.createdAt,
      hasPhoto: sql<boolean>`${client.photo} IS NOT NULL`,
      photoUpdatedAt: client.photoUpdatedAt,
    })
    .from(client)
    .where(and(eq(client.id, id), eq(client.gymId, ctx.gym.id)));
  if (!c) return null;

  const subs = await db
    .select({
      id: subscription.id,
      planName: subscription.planName,
      startDate: subscription.startDate,
      endDate: subscription.endDate,
      price: subscription.price,
      discount: subscription.discount,
      sessionsLimit: subscription.sessionsLimit,
      sessionsUsed: subscription.sessionsUsed,
      status: subscription.status,
      frozenAt: subscription.frozenAt,
      totalFrozenDays: subscription.totalFrozenDays,
      cancelReason: subscription.cancelReason,
      createdAt: subscription.createdAt,
      paid: sql<string>`coalesce((SELECT sum(p.amount) FROM payment p WHERE p.subscription_id = "subscription"."id" AND p.voided_at IS NULL), 0)`,
    })
    .from(subscription)
    .where(and(eq(subscription.clientId, id), eq(subscription.gymId, ctx.gym.id)))
    .orderBy(desc(subscription.startDate), desc(subscription.createdAt));

  const payments = await db
    .select({
      id: payment.id,
      receiptNumber: payment.receiptNumber,
      amount: payment.amount,
      method: payment.method,
      createdAt: payment.createdAt,
      voidedAt: payment.voidedAt,
      voidReason: payment.voidReason,
      subscriptionId: payment.subscriptionId,
      receivedByName: user.name,
    })
    .from(payment)
    .leftJoin(user, eq(user.id, payment.receivedBy))
    .where(and(eq(payment.clientId, id), eq(payment.gymId, ctx.gym.id)))
    .orderBy(desc(payment.createdAt))
    .limit(50);

  const visits = await db
    .select({ id: attendance.id, at: attendance.checkedInAt, granted: attendance.granted, denyReason: attendance.denyReason, method: attendance.method })
    .from(attendance)
    .where(and(eq(attendance.clientId, id), eq(attendance.gymId, ctx.gym.id)))
    .orderBy(desc(attendance.checkedInAt))
    .limit(30);

  const today = todayIn(ctx.gym.timezone);
  const subsWithDue = subs.map((s) => ({ ...s, paid: Number(s.paid), due: s.status === "canceled" ? 0 : Math.max(0, s.price - Number(s.paid)) }));
  const current =
    subsWithDue.find((s) => s.status !== "canceled" && s.startDate <= today && s.endDate >= today) ??
    subsWithDue.find((s) => s.status !== "canceled" && s.startDate > today) ??
    null;

  return {
    client: c,
    subscriptions: subsWithDue,
    current,
    balance: subsWithDue.reduce((a, s) => a + s.due, 0),
    payments,
    visits,
    today,
  };
}

/* -------------------------------------------------------------------------- */
/* Plans                                                                      */
/* -------------------------------------------------------------------------- */

export async function listPlans(ctx: GymContext, opts: { activeOnly?: boolean } = {}) {
  return db
    .select({
      id: plan.id,
      name: plan.name,
      description: plan.description,
      durationValue: plan.durationValue,
      durationUnit: plan.durationUnit,
      price: plan.price,
      activity: plan.activity,
      sessionsLimit: plan.sessionsLimit,
      accessFrom: plan.accessFrom,
      accessTo: plan.accessTo,
      active: plan.active,
      soldCount: sql<number>`(SELECT count(*)::int FROM subscription s WHERE s.plan_id = "plan"."id" AND s.status <> 'canceled')`,
    })
    .from(plan)
    .where(and(eq(plan.gymId, ctx.gym.id), opts.activeOnly ? eq(plan.active, true) : undefined))
    .orderBy(desc(plan.active), asc(plan.price));
}

/* -------------------------------------------------------------------------- */
/* Dashboard                                                                  */
/* -------------------------------------------------------------------------- */

export async function getDashboard(ctx: GymContext) {
  const tz = ctx.gym.timezone;
  const today = todayIn(tz);
  const dayStart = startOfDayUtc(today, tz);
  const monthStartIso = `${today.slice(0, 8)}01`;
  const monthStart = startOfDayUtc(monthStartIso, tz);
  const seriesStartIso = addDays(today, -29);
  const seriesStart = startOfDayUtc(seriesStartIso, tz);
  const soon = addDays(today, 7);
  const gymId = ctx.gym.id;

  const notVoided = isNull(payment.voidedAt);
  const [[todayRev], [monthRev], [checkins], [activeMembers], [inside]] = await Promise.all([
    db.select({ v: sql<string>`coalesce(sum(${payment.amount}),0)` }).from(payment).where(and(eq(payment.gymId, gymId), notVoided, gte(payment.createdAt, dayStart))),
    db.select({ v: sql<string>`coalesce(sum(${payment.amount}),0)` }).from(payment).where(and(eq(payment.gymId, gymId), notVoided, gte(payment.createdAt, monthStart))),
    db.select({ v: sql<number>`count(*)::int` }).from(attendance).where(and(eq(attendance.gymId, gymId), eq(attendance.granted, true), gte(attendance.checkedInAt, dayStart))),
    db
      .select({ v: sql<number>`count(DISTINCT ${subscription.clientId})::int` })
      .from(subscription)
      .innerJoin(client, eq(client.id, subscription.clientId))
      .where(and(eq(subscription.gymId, gymId), eq(subscription.status, "active"), isNull(client.archivedAt), sql`${subscription.startDate} <= ${today}::date AND ${subscription.endDate} >= ${today}::date`)),
    db
      .select({ v: sql<number>`count(DISTINCT ${attendance.clientId})::int` })
      .from(attendance)
      .where(and(eq(attendance.gymId, gymId), eq(attendance.granted, true), gte(attendance.checkedInAt, sql`now() - interval '90 minutes'`))),
  ]);

  const debt = await db.execute<{ total: string; count: string }>(sql`
    SELECT coalesce(sum(due),0) AS total, count(DISTINCT client_id) FILTER (WHERE due > 0) AS count FROM (
      SELECT s.client_id, ${dueOf("s")} AS due FROM subscription s
      JOIN client c ON c.id = s.client_id AND c.archived_at IS NULL
      WHERE s.gym_id = ${gymId} AND s.status <> 'canceled'
    ) x`);

  // Members whose latest subscription ends within 7 days (and no renewal yet).
  const expiring = await db.execute<Record<string, unknown>>(sql`
    SELECT c.id, c.first_name, c.last_name, c.phone, last.end_date::text AS end_date, last.plan_name
    FROM client c
    JOIN LATERAL (
      SELECT s.end_date, s.plan_name FROM subscription s
      WHERE s.client_id = c.id AND s.status <> 'canceled'
      ORDER BY s.end_date DESC LIMIT 1
    ) last ON true
    WHERE c.gym_id = ${gymId} AND c.archived_at IS NULL
      AND last.end_date BETWEEN ${today}::date AND ${soon}::date
    ORDER BY last.end_date ASC LIMIT 8`);

  const series = await db.execute<{ day: string; total: string }>(sql`
    SELECT to_char((p.created_at AT TIME ZONE ${tz})::date, 'YYYY-MM-DD') AS day, sum(p.amount) AS total
    FROM payment p
    WHERE p.gym_id = ${gymId} AND p.voided_at IS NULL AND p.created_at >= ${seriesStart.toISOString()}::timestamptz
    GROUP BY 1`);
  const byDay = new Map(series.rows.map((r) => [r.day, Number(r.total)]));
  const revenueSeries = Array.from({ length: 30 }, (_, i) => {
    const d = addDays(seriesStartIso, i);
    return { day: d, total: byDay.get(d) ?? 0 };
  });

  const hours = await db.execute<{ h: number; n: number }>(sql`
    SELECT extract(hour FROM a.checked_in_at AT TIME ZONE ${tz})::int AS h, count(*)::int AS n
    FROM attendance a
    WHERE a.gym_id = ${gymId} AND a.granted AND a.checked_in_at >= now() - interval '28 days'
    GROUP BY 1`);
  const peakHours = Array.from({ length: 24 }, (_, h) => ({ h, n: hours.rows.find((r) => Number(r.h) === h)?.n ?? 0 }));

  const openRegisters = await db
    .select({ id: cashSession.id, openedAt: cashSession.openedAt, name: user.name, openingFloat: cashSession.openingFloat })
    .from(cashSession)
    .innerJoin(user, eq(user.id, cashSession.openedBy))
    .where(and(eq(cashSession.gymId, gymId), isNull(cashSession.closedAt)));

  const alerts = await db
    .select({ id: auditLog.id, action: auditLog.action, severity: auditLog.severity, createdAt: auditLog.createdAt, actor: user.name, metadata: auditLog.metadata })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
    .where(and(eq(auditLog.gymId, gymId), sql`${auditLog.severity} <> 'info'`, gte(auditLog.createdAt, sql`now() - interval '7 days'`)))
    .orderBy(desc(auditLog.createdAt))
    .limit(6);

  const [totalMembers] = await db
    .select({ v: sql<number>`count(*)::int` })
    .from(client)
    .where(and(eq(client.gymId, gymId), isNull(client.archivedAt)));

  return {
    today,
    todayRevenue: Number(todayRev.v),
    monthRevenue: Number(monthRev.v),
    checkinsToday: checkins.v,
    activeMembers: activeMembers.v,
    insideNow: inside.v,
    totalMembers: totalMembers.v,
    debtTotal: Number(debt.rows[0]?.total ?? 0),
    debtCount: Number(debt.rows[0]?.count ?? 0),
    expiring: expiring.rows.map((r) => ({
      id: r.id as string,
      name: `${r.first_name} ${r.last_name}`,
      phone: (r.phone as string) ?? null,
      endDate: r.end_date as string,
      planName: r.plan_name as string,
    })),
    revenueSeries,
    peakHours,
    openRegisters,
    alerts,
  };
}

/* -------------------------------------------------------------------------- */
/* Payments, cash, attendance, audit, staff                                   */
/* -------------------------------------------------------------------------- */

export async function listPayments(ctx: GymContext, opts: { from: string; to: string; mineOnly: boolean }) {
  const tz = ctx.gym.timezone;
  const start = startOfDayUtc(opts.from, tz);
  const end = startOfDayUtc(addDays(opts.to, 1), tz);
  return db
    .select({
      id: payment.id,
      receiptNumber: payment.receiptNumber,
      amount: payment.amount,
      method: payment.method,
      createdAt: payment.createdAt,
      voidedAt: payment.voidedAt,
      voidReason: payment.voidReason,
      note: payment.note,
      clientId: client.id,
      clientName: sql<string>`${client.firstName} || ' ' || ${client.lastName}`,
      receivedByName: user.name,
      cashClosed: sql<boolean>`EXISTS (SELECT 1 FROM cash_session cs WHERE cs.id = "payment"."cash_session_id" AND cs.closed_at IS NOT NULL)`,
    })
    .from(payment)
    .innerJoin(client, eq(client.id, payment.clientId))
    .leftJoin(user, eq(user.id, payment.receivedBy))
    .where(
      and(
        eq(payment.gymId, ctx.gym.id),
        gte(payment.createdAt, start),
        lt(payment.createdAt, end),
        opts.mineOnly ? eq(payment.receivedBy, ctx.user.id) : undefined,
      ),
    )
    .orderBy(desc(payment.createdAt))
    .limit(500);
}

export async function getCashOverview(ctx: GymContext) {
  const [mine] = await db
    .select()
    .from(cashSession)
    .where(and(eq(cashSession.gymId, ctx.gym.id), eq(cashSession.openedBy, ctx.user.id), isNull(cashSession.closedAt)));

  let current: null | {
    id: string;
    openedAt: Date;
    openingFloat: number;
    cashIn: number;
    count: number;
    expected: number;
    byMethod: { method: string; total: number }[];
  } = null;

  if (mine) {
    const [cash] = await db
      .select({ total: sql<string>`coalesce(sum(${payment.amount}),0)`, count: sql<number>`count(*)::int` })
      .from(payment)
      .where(and(eq(payment.cashSessionId, mine.id), isNull(payment.voidedAt)));
    // Non-cash payments taken by this person since the register opened (informational).
    const methods = await db
      .select({ method: payment.method, total: sql<string>`sum(${payment.amount})` })
      .from(payment)
      .where(and(eq(payment.gymId, ctx.gym.id), eq(payment.receivedBy, ctx.user.id), isNull(payment.voidedAt), gte(payment.createdAt, mine.openedAt)))
      .groupBy(payment.method);
    current = {
      id: mine.id,
      openedAt: mine.openedAt,
      openingFloat: mine.openingFloat,
      cashIn: Number(cash.total),
      count: cash.count,
      expected: mine.openingFloat + Number(cash.total),
      byMethod: methods.map((m) => ({ method: m.method, total: Number(m.total) })),
    };
  }

  const opener = sql`(SELECT u.name FROM "user" u WHERE u.id = "cash_session"."opened_by")`;
  const history = await db
    .select({
      id: cashSession.id,
      openedAt: cashSession.openedAt,
      closedAt: cashSession.closedAt,
      openingFloat: cashSession.openingFloat,
      expectedCash: cashSession.expectedCash,
      countedCash: cashSession.countedCash,
      difference: cashSession.difference,
      closingNote: cashSession.closingNote,
      openedByName: sql<string>`${opener}`,
      liveCash: sql<string>`coalesce((SELECT sum(p.amount) FROM payment p WHERE p.cash_session_id = "cash_session"."id" AND p.voided_at IS NULL), 0)`,
    })
    .from(cashSession)
    .where(and(eq(cashSession.gymId, ctx.gym.id), ctx.can("cash.readAll") ? undefined : eq(cashSession.openedBy, ctx.user.id)))
    .orderBy(desc(cashSession.openedAt))
    .limit(60);

  return { current, history: history.map((h) => ({ ...h, liveCash: Number(h.liveCash) })) };
}

export async function listTodayAttendance(ctx: GymContext) {
  const today = todayIn(ctx.gym.timezone);
  return db
    .select({
      id: attendance.id,
      at: attendance.checkedInAt,
      granted: attendance.granted,
      denyReason: attendance.denyReason,
      method: attendance.method,
      clientId: client.id,
      clientName: sql<string>`${client.firstName} || ' ' || ${client.lastName}`,
      hasPhoto: sql<boolean>`${client.photo} IS NOT NULL`,
      photoVersion: sql<number>`coalesce(extract(epoch from ${client.photoUpdatedAt})::bigint, 0)`,
    })
    .from(attendance)
    .innerJoin(client, eq(client.id, attendance.clientId))
    .where(and(eq(attendance.gymId, ctx.gym.id), gte(attendance.checkedInAt, startOfDayUtc(today, ctx.gym.timezone))))
    .orderBy(desc(attendance.checkedInAt))
    .limit(100);
}

export async function listAudit(ctx: GymContext, opts: { severity?: string; page?: number }) {
  const pageSize = 50;
  const page = Math.max(opts.page ?? 1, 1);
  const sev = opts.severity === "warning" || opts.severity === "critical" ? opts.severity : undefined;
  return db
    .select({
      id: auditLog.id,
      action: auditLog.action,
      severity: auditLog.severity,
      entityType: auditLog.entityType,
      entityId: auditLog.entityId,
      metadata: auditLog.metadata,
      ip: auditLog.ip,
      createdAt: auditLog.createdAt,
      actor: user.name,
    })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
    .where(and(eq(auditLog.gymId, ctx.gym.id), sev ? eq(auditLog.severity, sev) : undefined))
    .orderBy(desc(auditLog.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
}

export async function listStaff(ctx: GymContext) {
  const members = await db
    .select({
      id: staffMember.id,
      userId: user.id,
      name: user.name,
      email: user.email,
      role: staffMember.role,
      active: staffMember.active,
      createdAt: staffMember.createdAt,
      lastSeen: sql<Date | null>`(SELECT max(s.updated_at) FROM session s WHERE s.user_id = "user"."id")`,
      monthCollected: sql<string>`coalesce((SELECT sum(p.amount) FROM payment p WHERE p.gym_id = ${ctx.gym.id} AND p.received_by = "user"."id" AND p.voided_at IS NULL AND p.created_at >= date_trunc('month', now())), 0)`,
    })
    .from(staffMember)
    .innerJoin(user, eq(user.id, staffMember.userId))
    .where(eq(staffMember.gymId, ctx.gym.id))
    .orderBy(asc(staffMember.createdAt));

  const invitations = await db
    .select({ id: staffInvitation.id, email: staffInvitation.email, role: staffInvitation.role, expiresAt: staffInvitation.expiresAt, createdAt: staffInvitation.createdAt })
    .from(staffInvitation)
    .where(and(eq(staffInvitation.gymId, ctx.gym.id), eq(staffInvitation.status, "pending"), gte(staffInvitation.expiresAt, new Date())))
    .orderBy(desc(staffInvitation.createdAt));

  return { members: members.map((m) => ({ ...m, monthCollected: Number(m.monthCollected) })), invitations };
}
