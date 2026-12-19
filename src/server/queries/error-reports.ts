import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { ERROR_SOURCES, type ErrorSource } from "@/db/schema/monitoring";

export const PERIODS = { "24h": 24, "7d": 24 * 7, "30d": 24 * 30, "90d": 24 * 90 } as const;
export type Period = keyof typeof PERIODS;
export type StatusFilter = "open" | "resolved" | "all";

export function parseFilters(sp: Record<string, string | string[] | undefined>) {
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) as string | undefined;
  const period = (one("period") as Period) in PERIODS ? (one("period") as Period) : "7d";
  const source = ERROR_SOURCES.includes(one("source") as ErrorSource) ? (one("source") as ErrorSource) : null;
  const status = (["open", "resolved", "all"] as const).includes(one("status") as StatusFilter) ? (one("status") as StatusFilter) : "open";
  return { period, source, status };
}

export type ErrorGroup = {
  fingerprint: string;
  n: number;
  users: number;
  lastSeen: Date;
  firstSeen: Date;
  source: ErrorSource;
  level: "error" | "warning";
  name: string;
  message: string;
  route: string | null;
  url: string | null;
  resolved: boolean;
};

const rows = <T>(r: { rows: unknown[] }) => r.rows as T[];

export async function getErrorGroups(f: { period: Period; source: ErrorSource | null; status: StatusFilter }): Promise<ErrorGroup[]> {
  const hours = PERIODS[f.period];
  const r = await db.execute(sql`
    WITH g AS (
      SELECT fingerprint, count(*)::int AS n, count(DISTINCT user_id)::int AS users, max(created_at) AS last_seen,
             (array_agg(id ORDER BY created_at DESC))[1] AS latest_id
      FROM error_report
      WHERE created_at > now() - make_interval(hours => ${hours}) ${f.source ? sql`AND source = ${f.source}` : sql``}
      GROUP BY fingerprint
    )
    SELECT g.fingerprint, g.n, g.users, g.last_seen AS "lastSeen",
           (SELECT min(x.created_at) FROM error_report x WHERE x.fingerprint = g.fingerprint) AS "firstSeen",
           e.source, e.level, e.name, e.message, e.route, e.url,
           (r.resolved_at IS NOT NULL AND r.resolved_at >= g.last_seen) AS resolved
    FROM g
    JOIN error_report e ON e.id = g.latest_id
    LEFT JOIN error_resolution r ON r.fingerprint = g.fingerprint
    ${f.status === "open" ? sql`WHERE NOT (r.resolved_at IS NOT NULL AND r.resolved_at >= g.last_seen)` : f.status === "resolved" ? sql`WHERE r.resolved_at IS NOT NULL AND r.resolved_at >= g.last_seen` : sql``}
    ORDER BY resolved, g.last_seen DESC
    LIMIT 300`);
  return rows<ErrorGroup>(r).map((g) => ({ ...g, lastSeen: new Date(g.lastSeen), firstSeen: new Date(g.firstSeen) }));
}

export async function getErrorStats(period: Period) {
  const hours = PERIODS[period];
  const r = await db.execute(sql`
    SELECT
      (SELECT count(*)::int FROM error_report WHERE created_at > now() - make_interval(hours => ${hours})) AS events,
      (SELECT count(*)::int FROM error_report WHERE created_at > now() - interval '24 hours') AS "last24h",
      (SELECT count(DISTINCT user_id)::int FROM error_report WHERE created_at > now() - make_interval(hours => ${hours})) AS users,
      (SELECT count(*)::int FROM (
         SELECT e.fingerprint, max(e.created_at) AS last FROM error_report e
         WHERE e.created_at > now() - make_interval(hours => ${hours}) GROUP BY e.fingerprint
       ) g LEFT JOIN error_resolution r ON r.fingerprint = g.fingerprint
       WHERE NOT (r.resolved_at IS NOT NULL AND r.resolved_at >= g.last)) AS "openGroups"`);
  return rows<{ events: number; last24h: number; users: number; openGroups: number }>(r)[0];
}

/** Open issues in the last 7 days (badge in the admin header). */
export async function countOpenErrorGroups() {
  return (await getErrorStats("7d")).openGroups;
}

export type Occurrence = {
  id: string;
  createdAt: Date;
  source: ErrorSource;
  level: string;
  name: string;
  message: string;
  stack: string | null;
  digest: string | null;
  route: string | null;
  url: string | null;
  method: string | null;
  statusCode: number | null;
  userAgent: string | null;
  context: Record<string, unknown> | null;
  userEmail: string | null;
  gymName: string | null;
};

export async function getErrorGroup(fingerprint: string) {
  const occ = rows<Occurrence>(
    await db.execute(sql`
      SELECT e.id, e.created_at AS "createdAt", e.source, e.level, e.name, e.message, e.stack, e.digest, e.route, e.url, e.method,
             e.status_code AS "statusCode", e.user_agent AS "userAgent", e.context, u.email AS "userEmail", g.name AS "gymName"
      FROM error_report e
      LEFT JOIN "user" u ON u.id = e.user_id
      LEFT JOIN gym g ON g.id = e.gym_id
      WHERE e.fingerprint = ${fingerprint}
      ORDER BY e.created_at DESC
      LIMIT 100`),
  ).map((o) => ({ ...o, createdAt: new Date(o.createdAt) }));
  if (!occ.length) return null;
  const agg = rows<{ n: number; users: number; firstSeen: Date; lastSeen: Date; resolvedAt: Date | null }>(
    await db.execute(sql`
      SELECT count(*)::int AS n, count(DISTINCT user_id)::int AS users, min(created_at) AS "firstSeen", max(created_at) AS "lastSeen",
             (SELECT resolved_at FROM error_resolution WHERE fingerprint = ${fingerprint}) AS "resolvedAt"
      FROM error_report WHERE fingerprint = ${fingerprint}`),
  )[0];
  const pages = rows<{ url: string | null; n: number }>(
    await db.execute(sql`SELECT url, count(*)::int AS n FROM error_report WHERE fingerprint = ${fingerprint} GROUP BY url ORDER BY n DESC LIMIT 20`),
  );
  // A browser error screen carries the digest of the server error behind it.
  const digests = [...new Set(occ.map((o) => o.digest).filter(Boolean))] as string[];
  const related = digests.length
    ? rows<{ fingerprint: string; message: string; source: string }>(
        await db.execute(sql`
          SELECT DISTINCT ON (fingerprint) fingerprint, message, source FROM error_report
          WHERE digest IN (${sql.join(digests.map((d) => sql`${d}`), sql`, `)}) AND fingerprint <> ${fingerprint}
          ORDER BY fingerprint, created_at DESC LIMIT 10`),
      )
    : [];
  const firstSeen = new Date(agg.firstSeen);
  const lastSeen = new Date(agg.lastSeen);
  const resolvedAt = agg.resolvedAt ? new Date(agg.resolvedAt) : null;
  return { occurrences: occ, n: agg.n, users: agg.users, firstSeen, lastSeen, resolved: !!resolvedAt && resolvedAt >= lastSeen, pages, related };
}

export type ExportRow = Occurrence & { fingerprint: string; gymId: string | null; userId: string | null };

export async function getErrorExport(period: Period) {
  return rows<ExportRow>(
    await db.execute(sql`
      SELECT e.id, e.created_at AS "createdAt", e.source, e.level, e.fingerprint, e.name, e.message, e.stack, e.digest, e.route, e.url, e.method,
             e.status_code AS "statusCode", e.user_agent AS "userAgent", e.context, e.user_id AS "userId", u.email AS "userEmail", e.gym_id AS "gymId", g.name AS "gymName"
      FROM error_report e
      LEFT JOIN "user" u ON u.id = e.user_id
      LEFT JOIN gym g ON g.id = e.gym_id
      WHERE e.created_at > now() - make_interval(hours => ${PERIODS[period]})
      ORDER BY e.created_at DESC
      LIMIT 20000`),
  );
}
