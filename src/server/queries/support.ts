import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { AnnouncementKind, TicketCategory, TicketStatus } from "@/db/schema/support";

const rows = <T>(r: { rows: unknown[] }) => r.rows as T[];
const toDate = (v: unknown) => (v == null ? null : new Date(v as string));

export type TicketRow = {
  id: string;
  gymId: string;
  gymName: string;
  category: TicketCategory;
  subject: string;
  status: TicketStatus;
  createdAt: Date;
  lastMessageAt: Date;
  adminUnread: boolean;
  gymUnread: boolean;
  authorName: string | null;
  authorEmail: string | null;
  messages: number;
  lastBody: string | null;
};

const TICKET_SELECT = sql`
  SELECT t.id, t.gym_id AS "gymId", g.name AS "gymName", t.category, t.subject, t.status, t.created_at AS "createdAt",
         t.last_message_at AS "lastMessageAt", t.admin_unread AS "adminUnread", t.gym_unread AS "gymUnread",
         u.name AS "authorName", u.email AS "authorEmail",
         (SELECT count(*)::int FROM support_message m WHERE m.ticket_id = t.id) AS messages,
         (SELECT m.body FROM support_message m WHERE m.ticket_id = t.id ORDER BY m.created_at DESC LIMIT 1) AS "lastBody"
  FROM support_ticket t
  JOIN gym g ON g.id = t.gym_id
  LEFT JOIN "user" u ON u.id = t.created_by`;

const mapTicket = (t: TicketRow): TicketRow => ({ ...t, createdAt: toDate(t.createdAt)!, lastMessageAt: toDate(t.lastMessageAt)! });

/* ---------------- gym side ---------------- */

export async function listGymTickets(gymId: string) {
  return rows<TicketRow>(await db.execute(sql`${TICKET_SELECT} WHERE t.gym_id = ${gymId} ORDER BY t.last_message_at DESC LIMIT 200`)).map(mapTicket);
}

export type MessageRow = { id: string; body: string; fromPlatform: boolean; createdAt: Date; authorName: string | null };

async function messagesOf(ticketId: string) {
  return rows<MessageRow>(
    await db.execute(sql`
      SELECT m.id, m.body, m.from_platform AS "fromPlatform", m.created_at AS "createdAt", u.name AS "authorName"
      FROM support_message m LEFT JOIN "user" u ON u.id = m.author_id
      WHERE m.ticket_id = ${ticketId} ORDER BY m.created_at ASC`),
  ).map((m) => ({ ...m, createdAt: toDate(m.createdAt)! }));
}

/** A ticket of this gym only (tenant check in the query). */
export async function getGymTicket(gymId: string, ticketId: string) {
  const [t] = rows<TicketRow>(await db.execute(sql`${TICKET_SELECT} WHERE t.id = ${ticketId} AND t.gym_id = ${gymId}`)).map(mapTicket);
  if (!t) return null;
  return { ...t, thread: await messagesOf(t.id) };
}

export type NotificationItem = { id: string; title: string; body: string; kind: AnnouncementKind; createdAt: Date; read: boolean; direct: boolean };

/** Platform announcements for this gym (all-gyms + this gym), newest first, with the user's read state. */
export async function getNotifications(gymId: string, userId: string, gymCreatedAt: Date) {
  const items = rows<NotificationItem>(
    await db.execute(sql`
      SELECT a.id, a.title, a.body, a.kind, a.created_at AS "createdAt", (r.user_id IS NOT NULL) AS read, (a.target_gym_id IS NOT NULL) AS direct
      FROM announcement a
      LEFT JOIN announcement_read r ON r.announcement_id = a.id AND r.user_id = ${userId}
      WHERE a.archived_at IS NULL
        AND (a.target_gym_id IS NULL OR a.target_gym_id = ${gymId})
        -- a new gym does not inherit the whole backlog of general news
        AND (a.target_gym_id IS NOT NULL OR a.created_at > ${gymCreatedAt.toISOString()}::timestamptz - interval '30 days')
      ORDER BY a.created_at DESC
      LIMIT 30`),
  ).map((a) => ({ ...a, createdAt: toDate(a.createdAt)! }));
  const [{ replies }] = rows<{ replies: number }>(
    await db.execute(sql`SELECT count(*)::int AS replies FROM support_ticket WHERE gym_id = ${gymId} AND gym_unread`),
  );
  return { items, unread: items.filter((i) => !i.read).length, replies };
}

/* ---------------- platform side ---------------- */

export type TicketFilter = TicketStatus | "all";

export async function listAllTickets(status: TicketFilter) {
  return rows<TicketRow>(
    await db.execute(sql`${TICKET_SELECT} ${status === "all" ? sql`` : sql`WHERE t.status = ${status}`} ORDER BY t.admin_unread DESC, t.last_message_at DESC LIMIT 300`),
  ).map(mapTicket);
}

export async function getTicketForAdmin(ticketId: string) {
  const [t] = rows<TicketRow>(await db.execute(sql`${TICKET_SELECT} WHERE t.id = ${ticketId}`)).map(mapTicket);
  if (!t) return null;
  const [g] = rows<{ city: string | null; billingStatus: string; ownerEmail: string | null; phone: string | null }>(
    await db.execute(sql`
      SELECT g.city, g.billing_status AS "billingStatus", g.phone,
             (SELECT u.email FROM staff_member s JOIN "user" u ON u.id = s.user_id WHERE s.gym_id = g.id AND s.role = 'owner' LIMIT 1) AS "ownerEmail"
      FROM gym g WHERE g.id = ${t.gymId}`),
  );
  return { ...t, gym: g, thread: await messagesOf(t.id) };
}

export async function supportCounts() {
  const [c] = rows<{ unread: number; open: number }>(
    await db.execute(sql`SELECT count(*) FILTER (WHERE admin_unread)::int AS unread, count(*) FILTER (WHERE status = 'open')::int AS open FROM support_ticket`),
  );
  return c;
}

export type AnnouncementRow = {
  id: string;
  title: string;
  body: string;
  kind: AnnouncementKind;
  targetGymId: string | null;
  targetGymName: string | null;
  createdAt: Date;
  archivedAt: Date | null;
  gymsRead: number;
  usersRead: number;
};

export async function listAnnouncements() {
  return rows<AnnouncementRow>(
    await db.execute(sql`
      SELECT a.id, a.title, a.body, a.kind, a.target_gym_id AS "targetGymId", g.name AS "targetGymName", a.created_at AS "createdAt",
             a.archived_at AS "archivedAt",
             (SELECT count(DISTINCT r.gym_id)::int FROM announcement_read r WHERE r.announcement_id = a.id) AS "gymsRead",
             (SELECT count(*)::int FROM announcement_read r WHERE r.announcement_id = a.id) AS "usersRead"
      FROM announcement a LEFT JOIN gym g ON g.id = a.target_gym_id
      ORDER BY a.created_at DESC LIMIT 200`),
  ).map((a) => ({ ...a, createdAt: toDate(a.createdAt)!, archivedAt: toDate(a.archivedAt) }));
}

export async function gymOptions() {
  return rows<{ id: string; name: string; city: string | null }>(await db.execute(sql`SELECT id, name, city FROM gym ORDER BY name LIMIT 2000`));
}

export async function countGyms() {
  return rows<{ n: number }>(await db.execute(sql`SELECT count(*)::int AS n FROM gym`))[0].n;
}
