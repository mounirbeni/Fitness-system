import { index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const ERROR_SOURCES = ["server", "action", "api", "proxy", "client", "cron", "webhook", "billing", "test"] as const;
export type ErrorSource = (typeof ERROR_SOURCES)[number];
export const ERROR_LEVELS = ["error", "warning"] as const;
export type ErrorLevel = (typeof ERROR_LEVELS)[number];

/**
 * One row per error event, written by src/lib/error-report.ts (server) and
 * /api/errors (browser). No foreign keys on purpose: a report must never be
 * blocked, and must survive the deletion of the user or gym it mentions.
 */
export const errorReport = pgTable(
  "error_report",
  {
    id: text()
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    source: text({ enum: ERROR_SOURCES }).notNull(),
    level: text({ enum: ERROR_LEVELS }).notNull().default("error"),
    /** Same error, same place → same fingerprint (used to group occurrences). */
    fingerprint: text().notNull(),
    name: text().notNull(),
    message: text().notNull(),
    stack: text(),
    /** Next.js error digest: links a browser error page to its server-side report. */
    digest: text(),
    /** Route file, e.g. /(app)/members/[id] */
    route: text(),
    /** Request path with secrets removed. */
    url: text(),
    method: text(),
    statusCode: integer(),
    userId: text(),
    gymId: text(),
    userAgent: text(),
    context: jsonb().$type<Record<string, unknown>>(),
  },
  (t) => [index("error_report_time_idx").on(t.createdAt), index("error_report_fp_time_idx").on(t.fingerprint, t.createdAt), index("error_report_digest_idx").on(t.digest)],
);

/** Marks an error group as handled. New occurrences after `resolvedAt` reopen it. */
export const errorResolution = pgTable("error_resolution", {
  fingerprint: text().primaryKey(),
  resolvedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  resolvedBy: text(),
  note: text(),
});
