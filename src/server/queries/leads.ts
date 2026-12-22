import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { lead, plan } from "@/db/schema/app";
import type { GymContext } from "@/lib/context";
import { pageParam } from "@/lib/validation";

export const LEAD_FILTERS = ["open", "won", "lost"] as const;
export type LeadFilter = (typeof LEAD_FILTERS)[number];
const STATUSES = { open: ["new", "contacted", "trial"], won: ["won"], lost: ["lost"] } as const;
export const LEADS_PER_PAGE = 50;

/** Open ones: whoever has to be called back first comes first. */
export async function listLeads(ctx: GymContext, filter: LeadFilter, page: unknown) {
  const where = and(eq(lead.gymId, ctx.gym.id), inArray(lead.status, [...STATUSES[filter]]));
  const [rows, [{ n }]] = await Promise.all([
    db
      .select({
        id: lead.id,
        name: lead.name,
        phone: lead.phone,
        status: lead.status,
        source: lead.source,
        clientId: lead.clientId,
        planId: lead.planId,
        planName: plan.name,
        followUpOn: lead.followUpOn,
        notes: lead.notes,
        createdAt: lead.createdAt,
      })
      .from(lead)
      .leftJoin(plan, eq(plan.id, lead.planId))
      .where(where)
      .orderBy(...(filter === "open" ? [sql`${lead.followUpOn} ASC NULLS LAST`] : []), desc(lead.createdAt))
      .limit(LEADS_PER_PAGE)
      .offset((pageParam(page) - 1) * LEADS_PER_PAGE),
    db.select({ n: sql<number>`count(*)::int` }).from(lead).where(where),
  ]);
  return { rows, total: n };
}
export type LeadRow = Awaited<ReturnType<typeof listLeads>>["rows"][number];

export async function getLead(ctx: GymContext, id: string) {
  const [row] = await db.select().from(lead).where(and(eq(lead.id, id), eq(lead.gymId, ctx.gym.id)));
  return row ?? null;
}

/** Shown next to the menu entry: nobody has answered these yet. */
export async function countNewLeads(gymId: string) {
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(lead)
    .where(and(eq(lead.gymId, gymId), eq(lead.status, "new")));
  return n;
}
