import { memberNumberOf, parseHikEvent } from "@/lib/devices";
import { isAppError } from "@/lib/errors";
import { reportRequestError } from "@/lib/error-report";
import { hitRateLimit } from "@/lib/rate-limit";
import { findDevice, recordDeviceEntry } from "@/server/devices";

const MAX_BODY = 4_000_000;

/** Hikvision sends JSON, or a form with the JSON in one field and a snapshot in another (never read or stored). */
async function eventJson(req: Request): Promise<unknown> {
  if (!(req.headers.get("content-type") ?? "").includes("multipart/form-data")) return req.json();
  for (const v of (await req.formData()).values()) {
    if (typeof v !== "string" && !v.type.includes("json")) continue;
    try {
      const json = JSON.parse(typeof v === "string" ? v : await v.text());
      if (json?.AccessControllerEvent) return json;
    } catch {
      /* not the event part */
    }
  }
  return null;
}

/** Entry reported by a Hikvision terminal or any other system. The address itself is the secret. */
export async function POST(req: Request, { params }: RouteContext<"/api/access/[token]">) {
  const { token } = await params;
  if (token.length < 20 || token.length > 100) return Response.json({ error: "not_found" }, { status: 404 });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return Response.json({ error: "too_large" }, { status: 413 });
  try {
    const found = await findDevice({ token });
    // A kiosk key only lets members scan their own code: it cannot report entries by member number.
    if (!found || found.device.kind === "kiosk") return Response.json({ error: "not_found" }, { status: 404 });
    if (!found.writable) return Response.json({ error: "read_only" }, { status: 403 });
    await hitRateLimit("device", found.device.id, { max: 240, windowSec: 60 });

    const json = await eventJson(req).catch(() => null);
    if (found.device.kind === "hikvision") {
      const entry = parseHikEvent(json);
      if (entry) await recordDeviceEntry(found, entry);
      // Heartbeats and failed attempts are acknowledged too, or the terminal resends them forever.
      return Response.json({ ok: true });
    }

    const body = (json ?? {}) as { member?: unknown; method?: unknown };
    const member = memberNumberOf(body.member);
    if (!member) return Response.json({ error: "invalid" }, { status: 400 });
    const method = body.method === "face" || body.method === "fingerprint" ? body.method : "device";
    const r = await recordDeviceEntry(found, { member, method, at: new Date() });
    if (!r) return Response.json({ granted: false, reason: "member_not_found" });
    return Response.json({ granted: r.granted, reason: r.reason ?? null, duplicate: !!r.duplicate, member: { number: r.client.memberNumber, name: r.client.name } });
  } catch (e) {
    if (isAppError(e)) return Response.json({ error: e.code }, { status: e.code === "rate_limited" ? 429 : 400 });
    await reportRequestError(e, { source: "api" });
    return Response.json({ error: "internal" }, { status: 500 });
  }
}
