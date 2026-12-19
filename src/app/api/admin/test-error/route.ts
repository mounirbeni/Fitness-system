import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Platform admins only: throws an unhandled error on purpose, so the whole
 * chain (Next.js → instrumentation → error reports) can be checked in production.
 */
export async function POST() {
  const session = await getSession();
  const user = session?.user as { platformRole?: string | null } | undefined;
  if (user?.platformRole !== "admin") return NextResponse.json({ error: "not_found" }, { status: 404 });
  throw new Error(`Test error from the admin panel (server) — ${new Date().toISOString()}`);
}
