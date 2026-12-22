import { eq } from "drizzle-orm";
import { db } from "@/db";
import { client } from "@/db/schema/app";
import { isAppError } from "@/lib/errors";
import { reportRequestError } from "@/lib/error-report";
import { hitRateLimit } from "@/lib/rate-limit";
import { checkInTx } from "@/server/check-in";
import { getKiosk } from "@/server/kiosk";

/**
 * A member's QR code shown to the self check-in screen. A plain route rather than a
 * server action: a tablet stays open for weeks, across deployments.
 */
export async function POST(req: Request) {
  try {
    const kiosk = await getKiosk();
    if (!kiosk) return Response.json({ error: "not_linked" }, { status: 401 });
    if (!kiosk.writable) return Response.json({ error: "read_only" }, { status: 403 });
    await hitRateLimit("device", kiosk.device.id, { max: 240, windowSec: 60 });

    const body = (await req.json().catch(() => null)) as { code?: unknown } | null;
    const code = typeof body?.code === "string" ? body.code.trim() : "";
    if (!/^[A-Za-z0-9_-]{10,200}$/.test(code)) return Response.json({ error: "member_not_found" }, { status: 404 });

    const r = await db.transaction((tx) => checkInTx(tx, kiosk.gym, { where: eq(client.qrToken, code), method: "qr", deviceId: kiosk.device.id }));
    // Everyone near the door can read this screen: no surname, no photo, no unpaid amount.
    return Response.json({
      granted: r.granted,
      reason: r.reason ?? null,
      duplicate: !!r.duplicate,
      name: r.client.name.split(" ")[0],
      endDate: r.subscription?.endDate ?? null,
      sessionsLeft: r.subscription?.sessionsLeft ?? null,
    });
  } catch (e) {
    if (isAppError(e)) return Response.json({ error: e.code }, { status: e.code === "member_not_found" ? 404 : e.code === "rate_limited" ? 429 : 400 });
    await reportRequestError(e, { source: "api" });
    return Response.json({ error: "internal" }, { status: 500 });
  }
}
