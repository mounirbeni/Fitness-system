import { boolean, index, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "./auth";
import { gym } from "./app";

export const TICKET_CATEGORIES = ["complaint", "problem", "billing", "question", "suggestion"] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];
export const TICKET_STATUSES = ["open", "answered", "closed"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];
export const ANNOUNCEMENT_KINDS = ["info", "update", "important"] as const;
export type AnnouncementKind = (typeof ANNOUNCEMENT_KINDS)[number];

const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const at = () => timestamp({ withTimezone: true }).defaultNow().notNull();

/** A conversation opened by a gym with the platform team (complaint, problem, question…). */
export const supportTicket = pgTable(
  "support_ticket",
  {
    id: id(),
    gymId: text()
      .notNull()
      .references(() => gym.id),
    createdBy: text().references(() => user.id),
    category: text({ enum: TICKET_CATEGORIES }).notNull(),
    subject: text().notNull(),
    status: text({ enum: TICKET_STATUSES }).notNull().default("open"),
    createdAt: at(),
    lastMessageAt: at(),
    /** New message from the gym not yet read by the platform. */
    adminUnread: boolean().notNull().default(true),
    /** New reply from the platform not yet read by the gym. */
    gymUnread: boolean().notNull().default(false),
  },
  (t) => [index("support_ticket_gym_idx").on(t.gymId, t.lastMessageAt), index("support_ticket_status_idx").on(t.status, t.lastMessageAt)],
);

export const supportMessage = pgTable(
  "support_message",
  {
    id: id(),
    ticketId: text()
      .notNull()
      .references(() => supportTicket.id, { onDelete: "cascade" }),
    authorId: text().references(() => user.id),
    fromPlatform: boolean().notNull().default(false),
    body: text().notNull(),
    createdAt: at(),
  },
  (t) => [index("support_message_ticket_idx").on(t.ticketId, t.createdAt)],
);

/** Notification / update / message from the platform to every gym or to one gym. */
export const announcement = pgTable(
  "announcement",
  {
    id: id(),
    title: text().notNull(),
    body: text().notNull(),
    kind: text({ enum: ANNOUNCEMENT_KINDS }).notNull().default("info"),
    /** null = all gyms. */
    targetGymId: text().references(() => gym.id),
    createdBy: text().references(() => user.id),
    createdAt: at(),
    archivedAt: timestamp({ withTimezone: true }),
  },
  (t) => [index("announcement_time_idx").on(t.createdAt), index("announcement_target_idx").on(t.targetGymId)],
);

export const announcementRead = pgTable(
  "announcement_read",
  {
    announcementId: text()
      .notNull()
      .references(() => announcement.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    gymId: text().references(() => gym.id),
    readAt: at(),
  },
  (t) => [primaryKey({ columns: [t.announcementId, t.userId] })],
);

export const QUOTE_SIZES = ["s", "m", "l", "multi"] as const;

/** "Price on request" form of the public site: someone who wants to be called back. */
export const quoteRequest = pgTable(
  "quote_request",
  {
    id: id(),
    name: text().notNull(),
    gymName: text().notNull(),
    phone: text().notNull(),
    size: text({ enum: QUOTE_SIZES }).notNull(),
    message: text(),
    createdAt: at(),
    handledAt: timestamp({ withTimezone: true }),
  },
  (t) => [index("quote_request_time_idx").on(t.createdAt)],
);
