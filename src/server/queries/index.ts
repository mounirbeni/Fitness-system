import "server-only";
import type { ActivityId } from "@/lib/activities";
import { and, asc, desc, eq, gte, isNull, lt, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema/auth";
import {
  invoice,
  attendance,
  auditLog,
  cashSession,
  client,
  expense,
  payment,
  plan,
  productSale,
  staffInvitation,
  staffMember,
  subscription,
} from "@/db/schema/app";
import { addDays, startOfDayUtc, todayIn } from "@/lib/dates";
import type { GymContext } from "@/lib/context";
import { escapeLike, pageParam, phoneSearchDigits } from "@/lib/validation";

export type ClientStatus = "active" | "expiring" | "expired" | "frozen" | "upcoming" | "none" | "archived";

/** SQL: amount due per member who owes something (one pass over the tables, for lists and totals). */
const dueByClient = (gymId: string) => sql`
  SELECT s.client_id, sum(s.price - coalesce(p.paid, 0)) AS due
  FROM subscription s
  LEFT JOIN (
    SELECT subscription_id, sum(amount) AS paid FROM payment
    WHERE gym_id = ${gymId} AND voided_at IS NULL AND subscription_id IS NOT NULL
    GROUP BY 1
  ) p ON p.subscription_id = s.id
  WHERE s.gym_id = ${gymId} AND s.status <> 'canceled' AND s.price > coalesce(p.paid, 0)
  GROUP BY 1`;

/** SQL: amount still due on a subscription row (aliased `s`). */
const dueOf = (subAlias: string) => sql.raw(`greatest(${subAlias}.price - coalesce((
  SELECT sum(p.amount) FROM payment p WHERE p.subscription_id = ${subAlias}.id AND p.voided_at IS NULL
), 0), 0)`);

/** Members with a running subscription who haven't come for this many days need a nudge. */
export const INACTIVE_DAYS = 14;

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
  createdAt: Date;
};

export async function listClients(
  ctx: GymContext,
  opts: { q?: string; filter?: string; activity?: ActivityId | null; page?: number; pageSize?: number; /** Every match (export). */ all?: boolean },
): Promise<{ rows: ClientRow[]; total: number }> {
  const today = todayIn(ctx.gym.timezone);
  const soon = addDays(today, 7);
  const pageSize = opts.all ? 50_000 : Math.min(Math.max(opts.pageSize ?? 25, 1), 100);
  const page = opts.all ? 1 : pageParam(opts.page);
  const q = (opts.q ?? "").trim().slice(0, 80);

  const phone = phoneSearchDigits(q);
  const phoneClause = phone ? sql`OR c.phone LIKE ${"%" + phone + "%"}` : sql``;
  const like = `%${escapeLike(q)}%`;
  const search = q
    ? sql`AND (
        (c.first_name || ' ' || c.last_name) ILIKE ${like}
        OR (c.last_name || ' ' || c.first_name) ILIKE ${like}
        ${phoneClause}
        OR c.member_number::text = ${q.replace(/^#/, "")}
        OR c.national_id ILIKE ${escapeLike(q)}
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
    inactive: sql`AND status IN ('active','expiring') AND start_date <= ${addDays(today, -INACTIVE_DAYS)}::date
      AND NOT EXISTS (
        SELECT 1 FROM attendance a
        WHERE a.client_id = rows.id AND a.granted AND a.checked_in_at >= now() - make_interval(days => ${INACTIVE_DAYS})
      )`,
  };
  // Filters on the status itself need it for many members; the others can pick the page first.
  const statusFilter = opts.filter && opts.filter !== "debt" && opts.filter !== "archived" ? filters[opts.filter] : undefined;

  // Cheap first pass: only these members can end up with the wanted status.
  const running = sql`SELECT s.client_id FROM subscription s WHERE s.gym_id = ${ctx.gym.id} AND s.status = 'active' AND s.end_date >= ${today}::date`;
  const candidates: Record<string, ReturnType<typeof sql>> = {
    active: sql`AND c.id IN (${running})`,
    expiring: sql`AND c.id IN (${running})`,
    inactive: sql`AND c.id IN (${running})`,
    expired: sql`AND c.id NOT IN (${running})`,
    frozen: sql`AND c.id IN (SELECT s.client_id FROM subscription s WHERE s.gym_id = ${ctx.gym.id} AND s.status = 'frozen')`,
    debt: sql`AND c.id IN (SELECT client_id FROM due)`,
  };
  const archived = opts.filter === "archived" ? sql`AND c.archived_at IS NOT NULL` : statusFilter || opts.filter !== "debt" ? sql`AND c.archived_at IS NULL` : sql``;

  // Members with a current or upcoming subscription in this activity.
  const activityClause = opts.activity
    ? sql`AND EXISTS (
        SELECT 1 FROM subscription s JOIN plan p ON p.id = s.plan_id
        WHERE s.client_id = c.id AND s.gym_id = ${ctx.gym.id} AND s.status <> 'canceled'
          AND s.end_date >= ${today}::date AND p.activity = ${opts.activity}
      )`
    : sql``;

  // Status is needed for every member, but balances and last visits are only
  // computed for the page shown (one grouped pass when all of them are needed).
  const wholeGym = opts.all || opts.filter === "debt";
  const balance = wholeGym
    ? sql`coalesce((SELECT d.due FROM due d WHERE d.client_id = page.id), 0)`
    : sql`coalesce((SELECT sum(${dueOf("s")}) FROM subscription s WHERE s.gym_id = ${ctx.gym.id} AND s.client_id = page.id AND s.status <> 'canceled'), 0)`;
  const pageOf = sql`ORDER BY created_at DESC, member_number DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`;
  const base = sql`
    WITH ${wholeGym ? sql`due AS MATERIALIZED (${dueByClient(ctx.gym.id)}),` : sql``}
    members AS (
      SELECT c.id, c.member_number, c.first_name, c.last_name, c.phone, c.photo_updated_at, c.archived_at, c.created_at
        ${statusFilter ? sql`` : sql`, count(*) OVER() AS total`}
      FROM client c
      WHERE c.gym_id = ${ctx.gym.id} ${archived} ${candidates[opts.filter ?? ""] ?? sql``} ${search} ${activityClause}
      ${statusFilter ? sql`` : pageOf}
    ),
    rows AS (
      SELECT c.id, c.member_number, c.first_name, c.last_name, c.phone,
        (c.photo_updated_at IS NOT NULL) AS has_photo,
        coalesce(extract(epoch from c.photo_updated_at)::bigint, 0) AS photo_version,
        ${statusExpr} AS status,
        cur.plan_name, cur.start_date, cur.end_date::text AS end_date,
        c.created_at ${statusFilter ? sql`` : sql`, c.total`}
      FROM members c
      LEFT JOIN LATERAL (
        SELECT s.id, s.status, s.plan_name, s.start_date, s.end_date FROM subscription s
        WHERE s.gym_id = ${ctx.gym.id} AND s.client_id = c.id AND s.status <> 'canceled'
        ORDER BY (s.start_date <= ${today}::date AND (s.end_date >= ${today}::date OR s.status = 'frozen')) DESC,
          (s.status = 'active') DESC, s.end_date DESC
        LIMIT 1
      ) cur ON true
    ),
    page AS (${statusFilter ? sql`SELECT *, count(*) OVER() AS total FROM rows WHERE true ${statusFilter} ${pageOf}` : sql`SELECT * FROM rows`})
    SELECT page.*, (${balance})::bigint AS balance,
      (SELECT max(a.checked_in_at) FROM attendance a WHERE a.client_id = page.id AND a.granted) AS last_visit
    FROM page
    ORDER BY created_at DESC, member_number DESC`;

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
    createdAt: new Date(r.created_at as string),
  }));
  return { rows, total: res.rows.length ? Number(res.rows[0].total) : 0 };
}

/* -------------------------------------------------------------------------- */
/* Member detail                                                              */
/* -------------------------------------------------------------------------- */

const cashClosedSql = sql<boolean>`EXISTS (SELECT 1 FROM cash_session cs WHERE cs.id = "payment"."cash_session_id" AND cs.closed_at IS NOT NULL)`;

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

  const subsQuery = db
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

  const paymentsQuery = db
    .select({
      id: payment.id,
      receiptNumber: payment.receiptNumber,
      amount: payment.amount,
      method: payment.method,
      createdAt: payment.createdAt,
      voidedAt: payment.voidedAt,
      voidReason: payment.voidReason,
      subscriptionId: payment.subscriptionId,
      cashClosed: cashClosedSql,
      receivedByName: user.name,
      invoiceId: invoice.id,
    })
    .from(payment)
    .leftJoin(invoice, eq(invoice.paymentId, payment.id))
    .leftJoin(user, eq(user.id, payment.receivedBy))
    .where(and(eq(payment.clientId, id), eq(payment.gymId, ctx.gym.id)))
    .orderBy(desc(payment.createdAt))
    .limit(50);

  const visitsQuery = db
    .select({ id: attendance.id, at: attendance.checkedInAt, granted: attendance.granted, denyReason: attendance.denyReason, method: attendance.method })
    .from(attendance)
    .where(and(eq(attendance.clientId, id), eq(attendance.gymId, ctx.gym.id)))
    .orderBy(desc(attendance.checkedInAt))
    .limit(30);

  const [subs, payments, visits] = await Promise.all([subsQuery, paymentsQuery, visitsQuery]);
  const today = todayIn(ctx.gym.timezone);
  const subsWithDue = subs.map((s) => ({ ...s, paid: Number(s.paid), due: s.status === "canceled" ? 0 : Math.max(0, s.price - Number(s.paid)) }));
  const current =
    subsWithDue.find((s) => s.status === "active" && s.startDate <= today && s.endDate >= today) ??
    // A paused subscription stays current past its end date: it can still be resumed.
    subsWithDue.find((s) => s.status === "frozen") ??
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
      // Only the plans page shows it (pickers of active plans don't).
      soldCount: opts.activeOnly
        ? sql<number>`0`
        : sql<number>`(SELECT count(*)::int FROM subscription s WHERE s.plan_id = "plan"."id" AND s.status <> 'canceled')`,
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

  /** Everything collected: member payments + shop sales. */
  const collected = (since: Date) =>
    db
      .execute<{ v: string }>(
        sql`SELECT (SELECT coalesce(sum(amount), 0) FROM payment WHERE gym_id = ${gymId} AND voided_at IS NULL AND created_at >= ${since.toISOString()}::timestamptz)
          + (SELECT coalesce(sum(amount), 0) FROM product_sale WHERE gym_id = ${gymId} AND voided_at IS NULL AND created_at >= ${since.toISOString()}::timestamptz) AS v`,
      )
      .then((r) => r.rows);
  const countersQuery = Promise.all([
    collected(dayStart),
    collected(monthStart),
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

  const debtQuery = db.execute<{ total: string; count: string }>(sql`
    SELECT coalesce(sum(d.due), 0) AS total, count(*) FILTER (WHERE d.due > 0) AS count
    FROM (${dueByClient(gymId)}) d
    JOIN client c ON c.id = d.client_id AND c.archived_at IS NULL`);

  // Members whose latest subscription ends within 7 days (and no renewal yet).
  const expiringQuery = db.execute<Record<string, unknown>>(sql`
    SELECT c.id, c.first_name, c.last_name, c.phone, s.end_date::text AS end_date, s.plan_name
    FROM subscription s
    JOIN client c ON c.id = s.client_id AND c.archived_at IS NULL
    WHERE s.gym_id = ${gymId} AND s.status = 'active' AND s.end_date BETWEEN ${today}::date AND ${soon}::date
      AND NOT EXISTS (
        SELECT 1 FROM subscription n
        WHERE n.gym_id = ${gymId} AND n.client_id = s.client_id AND n.status <> 'canceled'
          AND (n.end_date > s.end_date OR (n.end_date = s.end_date AND n.id > s.id))
      )
    ORDER BY s.end_date ASC, c.id LIMIT 8`);

  const seriesQuery = db.execute<{ day: string; total: string }>(sql`
    SELECT to_char((p.created_at AT TIME ZONE ${tz})::date, 'YYYY-MM-DD') AS day, sum(p.amount) AS total
    FROM (
      SELECT created_at, amount FROM payment
      WHERE gym_id = ${gymId} AND voided_at IS NULL AND created_at >= ${seriesStart.toISOString()}::timestamptz
      UNION ALL
      SELECT created_at, amount FROM product_sale
      WHERE gym_id = ${gymId} AND voided_at IS NULL AND created_at >= ${seriesStart.toISOString()}::timestamptz
    ) p
    GROUP BY 1`);
  const hoursQuery = db.execute<{ h: number; n: number }>(sql`
    SELECT extract(hour FROM a.checked_in_at AT TIME ZONE ${tz})::int AS h, count(*)::int AS n
    FROM attendance a
    WHERE a.gym_id = ${gymId} AND a.granted AND a.checked_in_at >= now() - interval '30 days'
    GROUP BY 1`);
  const openRegistersQuery = db
    .select({ id: cashSession.id, openedAt: cashSession.openedAt, name: user.name, openingFloat: cashSession.openingFloat })
    .from(cashSession)
    .innerJoin(user, eq(user.id, cashSession.openedBy))
    .where(and(eq(cashSession.gymId, gymId), isNull(cashSession.closedAt)));

  const alertsQuery = db
    .select({ id: auditLog.id, action: auditLog.action, severity: auditLog.severity, createdAt: auditLog.createdAt, actor: user.name, metadata: auditLog.metadata })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
    .where(and(eq(auditLog.gymId, gymId), sql`${auditLog.severity} <> 'info'`, gte(auditLog.createdAt, sql`now() - interval '7 days'`)))
    .orderBy(desc(auditLog.createdAt))
    .limit(6);

  const totalMembersQuery = db
    .select({ v: sql<number>`count(*)::int` })
    .from(client)
    .where(and(eq(client.gymId, gymId), isNull(client.archivedAt)));

  // One round trip's worth of waiting instead of one per block.
  const [[[todayRev], [monthRev], [checkins], [activeMembers], [inside]], debt, expiring, series, hours, openRegisters, alerts, [totalMembers]] =
    await Promise.all([countersQuery, debtQuery, expiringQuery, seriesQuery, hoursQuery, openRegistersQuery, alertsQuery, totalMembersQuery]);

  const byDay = new Map(series.rows.map((r) => [r.day, Number(r.total)]));
  const revenueSeries = Array.from({ length: 30 }, (_, i) => {
    const d = addDays(seriesStartIso, i);
    return { day: d, total: byDay.get(d) ?? 0 };
  });

  const peakHours = Array.from({ length: 24 }, (_, h) => ({ h, n: hours.rows.find((r) => Number(r.h) === h)?.n ?? 0 }));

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

type PaymentRange = { from: string; to: string; mineOnly: boolean };

function paymentsIn(ctx: GymContext, opts: PaymentRange) {
  const tz = ctx.gym.timezone;
  return and(
    eq(payment.gymId, ctx.gym.id),
    gte(payment.createdAt, startOfDayUtc(opts.from, tz)),
    lt(payment.createdAt, startOfDayUtc(addDays(opts.to, 1), tz)),
    opts.mineOnly ? eq(payment.receivedBy, ctx.user.id) : undefined,
  );
}

export async function listPayments(ctx: GymContext, opts: PaymentRange & { page?: number; pageSize?: number }) {
  const pageSize = opts.pageSize ?? 50;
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
      cashClosed: cashClosedSql,
      clientAddress: client.address,
      invoiceId: invoice.id,
    })
    .from(payment)
    .leftJoin(invoice, eq(invoice.paymentId, payment.id))
    .innerJoin(client, eq(client.id, payment.clientId))
    .leftJoin(user, eq(user.id, payment.receivedBy))
    .where(paymentsIn(ctx, opts))
    .orderBy(desc(payment.createdAt), desc(payment.receiptNumber))
    .limit(pageSize)
    .offset((pageParam(opts.page) - 1) * pageSize);
}

/** Totals over the whole period, whatever page is displayed. */
export async function getPaymentTotals(ctx: GymContext, opts: PaymentRange) {
  const rows = await db
    .select({
      method: payment.method,
      voided: sql<boolean>`${payment.voidedAt} IS NOT NULL`,
      total: sql<string>`sum(${payment.amount})`,
      count: sql<number>`count(*)::int`,
    })
    .from(payment)
    .where(paymentsIn(ctx, opts))
    .groupBy(payment.method, sql`${payment.voidedAt} IS NOT NULL`);
  const add = (list: typeof rows) => list.reduce((a, r) => ({ total: a.total + Number(r.total), count: a.count + r.count }), { total: 0, count: 0 });
  const valid = rows.filter((r) => !r.voided);
  return {
    valid: add(valid),
    voided: add(rows.filter((r) => r.voided)),
    byMethod: valid.map((r) => ({ method: r.method, total: Number(r.total) })).sort((a, b) => b.total - a.total),
  };
}

/* -------------------------------------------------------------------------- */
/* Expenses                                                                   */
/* -------------------------------------------------------------------------- */

/** Expenses between two calendar dates (inclusive), newest first. */
export async function listExpenses(ctx: GymContext, opts: { from: string; to: string }) {
  return db
    .select({
      id: expense.id,
      category: expense.category,
      amount: expense.amount,
      spentOn: expense.spentOn,
      note: expense.note,
      voidedAt: expense.voidedAt,
      createdByName: user.name,
    })
    .from(expense)
    .leftJoin(user, eq(user.id, expense.createdBy))
    .where(and(eq(expense.gymId, ctx.gym.id), gte(expense.spentOn, opts.from), lte(expense.spentOn, opts.to)))
    .orderBy(desc(expense.spentOn), desc(expense.createdAt));
}

export async function getCashOverview(ctx: GymContext) {
  const [current, history] = await Promise.all([openRegister(ctx), registerHistory(ctx)]);
  return { current, history: history.map((h) => ({ ...h, liveCash: Number(h.liveCash) })) };
}

/** The register this person has open, with what it should contain. */
async function openRegister(ctx: GymContext) {
  const [mine] = await db
    .select()
    .from(cashSession)
    .where(and(eq(cashSession.gymId, ctx.gym.id), eq(cashSession.openedBy, ctx.user.id), isNull(cashSession.closedAt)));

  if (!mine) return null;

  const [[cash], [shopCash], { rows: methods }] = await Promise.all([
    db
      .select({ total: sql<string>`coalesce(sum(${payment.amount}),0)`, count: sql<number>`count(*)::int` })
      .from(payment)
      .where(and(eq(payment.cashSessionId, mine.id), isNull(payment.voidedAt))),
    db
      .select({ total: sql<string>`coalesce(sum(${productSale.amount}),0)`, count: sql<number>`count(*)::int` })
      .from(productSale)
      .where(and(eq(productSale.cashSessionId, mine.id), isNull(productSale.voidedAt))),
    // Non-cash payments taken by this person since the register opened (informational).
    db.execute<{ method: string; total: string }>(sql`
      SELECT method, sum(amount) AS total FROM (
        SELECT gym_id, received_by, voided_at, created_at, method, amount FROM payment
        UNION ALL
        SELECT gym_id, received_by, voided_at, created_at, method, amount FROM product_sale
      ) x
      WHERE gym_id = ${ctx.gym.id} AND received_by = ${ctx.user.id} AND voided_at IS NULL AND created_at >= ${mine.openedAt.toISOString()}::timestamptz
      GROUP BY method`),
  ]);
  const cashIn = Number(cash.total) + Number(shopCash.total);
  return {
    id: mine.id,
    openedAt: mine.openedAt,
    openingFloat: mine.openingFloat,
    cashIn,
    count: cash.count + shopCash.count,
    expected: mine.openingFloat + cashIn,
    byMethod: methods.map((m) => ({ method: m.method, total: Number(m.total) })),
  };
}

async function registerHistory(ctx: GymContext) {
  const opener = sql`(SELECT u.name FROM "user" u WHERE u.id = "cash_session"."opened_by")`;
  return db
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
      liveCash: sql<string>`coalesce((SELECT sum(p.amount) FROM payment p WHERE p.cash_session_id = "cash_session"."id" AND p.voided_at IS NULL), 0)
        + coalesce((SELECT sum(x.amount) FROM product_sale x WHERE x.cash_session_id = "cash_session"."id" AND x.voided_at IS NULL), 0)`,
    })
    .from(cashSession)
    .where(and(eq(cashSession.gymId, ctx.gym.id), ctx.can("cash.readAll") ? undefined : eq(cashSession.openedBy, ctx.user.id)))
    .orderBy(desc(cashSession.openedAt))
    .limit(60);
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
  const page = pageParam(opts.page);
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
  const monthStart = startOfDayUtc(`${todayIn(ctx.gym.timezone).slice(0, 8)}01`, ctx.gym.timezone).toISOString();
  const membersQuery = db
    .select({
      id: staffMember.id,
      userId: user.id,
      name: user.name,
      email: user.email,
      role: staffMember.role,
      active: staffMember.active,
      createdAt: staffMember.createdAt,
      lastSeen: sql<Date | null>`(SELECT max(s.updated_at) FROM session s WHERE s.user_id = "user"."id")`,
      monthCollected: sql<string>`coalesce((SELECT sum(p.amount) FROM payment p WHERE p.gym_id = ${ctx.gym.id} AND p.received_by = "user"."id" AND p.voided_at IS NULL AND p.created_at >= ${monthStart}::timestamptz), 0)
        + coalesce((SELECT sum(x.amount) FROM product_sale x WHERE x.gym_id = ${ctx.gym.id} AND x.received_by = "user"."id" AND x.voided_at IS NULL AND x.created_at >= ${monthStart}::timestamptz), 0)`,
    })
    .from(staffMember)
    .innerJoin(user, eq(user.id, staffMember.userId))
    .where(eq(staffMember.gymId, ctx.gym.id))
    .orderBy(asc(staffMember.createdAt));

  const invitationsQuery = db
    .select({ id: staffInvitation.id, email: staffInvitation.email, role: staffInvitation.role, expiresAt: staffInvitation.expiresAt, createdAt: staffInvitation.createdAt })
    .from(staffInvitation)
    .where(and(eq(staffInvitation.gymId, ctx.gym.id), eq(staffInvitation.status, "pending"), gte(staffInvitation.expiresAt, new Date())))
    .orderBy(desc(staffInvitation.createdAt));

  const [members, invitations] = await Promise.all([membersQuery, invitationsQuery]);

  return { members: members.map((m) => ({ ...m, monthCollected: Number(m.monthCollected) })), invitations };
}
