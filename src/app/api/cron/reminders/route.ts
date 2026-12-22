import { NextResponse, type NextRequest } from "next/server";
import { isCron } from "@/lib/cron-auth";
import { sendReminders } from "@/server/member-mail";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Daily (Vercel Cron): emails members whose subscription is about to end or has just ended. */
export async function GET(req: NextRequest) {
  if (!isCron(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ ok: true, ...(await sendReminders()) });
}
