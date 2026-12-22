import "server-only";
import { eq, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";
import { rateLimit } from "@/db/schema/auth";
import { AppError } from "./errors";

/**
 * Better Auth only rate-limits its HTTP endpoints; server actions call `auth.api`
 * directly and bypass that limiter, so they count attempts here (same table).
 * Atomic upsert: concurrent requests can't slip under the limit.
 */
export async function hitRateLimit(name: string, id: string, opts: { max: number; windowSec: number }) {
  const key = `action:${name}:${id}`;
  const now = Date.now();
  const windowStart = now - opts.windowSec * 1000;
  const [row] = await db
    .insert(rateLimit)
    .values({ id: crypto.randomUUID(), key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`CASE WHEN ${rateLimit.lastRequest} < ${windowStart} THEN 1 ELSE ${rateLimit.count} + 1 END`,
        // Start of the current window (not of the last attempt), so the lock always ends.
        lastRequest: sql`CASE WHEN ${rateLimit.lastRequest} < ${windowStart} THEN ${now} ELSE ${rateLimit.lastRequest} END`,
      },
    })
    .returning({ count: rateLimit.count });
  if (row.count > opts.max) throw new AppError("rate_limited");
}

export async function clearRateLimit(name: string, id: string) {
  await db.delete(rateLimit).where(eq(rateLimit.key, `action:${name}:${id}`));
}

export async function requestIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}
