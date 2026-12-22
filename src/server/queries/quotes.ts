import "server-only";
import { count, desc, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { quoteRequest } from "@/db/schema/support";

export async function listQuotes() {
  return db
    .select()
    .from(quoteRequest)
    .orderBy(sql`${quoteRequest.handledAt} IS NOT NULL`, desc(quoteRequest.createdAt))
    .limit(200);
}

export async function countPendingQuotes() {
  const [r] = await db.select({ n: count() }).from(quoteRequest).where(isNull(quoteRequest.handledAt));
  return r.n;
}
