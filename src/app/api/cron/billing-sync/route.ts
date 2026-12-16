import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { gym } from "@/db/schema/app";
import { syncGymBilling } from "@/lib/billing";
import { paypalEnabled } from "@/lib/paypal";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  if (secret.length < 16) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/**
 * Daily safety net (Vercel Cron): re-reads every linked subscription from
 * PayPal, so a missed or delayed webhook can never leave a gym in the wrong state.
 */
export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!paypalEnabled()) return NextResponse.json({ ok: true, skipped: "billing_disabled" });

  const gyms = await db.select({ id: gym.id }).from(gym).where(isNotNull(gym.paypalSubscriptionId)).limit(1000);
  const stats = { checked: 0, updated: 0, failed: 0 };
  for (let i = 0; i < gyms.length; i += 5) {
    const batch = gyms.slice(i, i + 5);
    const results = await Promise.allSettled(batch.map((g) => syncGymBilling(g.id, "cron")));
    for (const r of results) {
      stats.checked++;
      if (r.status === "rejected") {
        stats.failed++;
        console.error("[billing] cron sync failed", r.reason);
      } else if (r.value?.ok && r.value.changed) stats.updated++;
    }
  }
  return NextResponse.json({ ok: true, ...stats });
}
