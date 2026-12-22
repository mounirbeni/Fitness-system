import { memberNumberOf, parseAnvizRecords, parseDahuaEvents, parseHikEvent, parseQueryEntry, type DeviceEntry } from "@/lib/devices";
import { isAppError } from "@/lib/errors";
import { reportRequestError } from "@/lib/error-report";
import { hitRateLimit } from "@/lib/rate-limit";
import { findDevice, recordDeviceEntry, type ConnectedDevice } from "@/server/devices";

const MAX_BODY = 4_000_000;

/** Hikvision and Dahua send JSON, or a form with the JSON in one field and a snapshot in another (never read or stored). */
async function eventJson(req: Request): Promise<unknown> {
  if (!(req.headers.get("content-type") ?? "").includes("multipart/form-data")) return req.json();
  for (const v of (await req.formData()).values()) {
    if (typeof v !== "string" && !v.type.includes("json")) continue;
    try {
      const json = JSON.parse(typeof v === "string" ? v : await v.text());
      if (json?.AccessControllerEvent || json?.Events) return json;
    } catch {
      /* not the event part */
    }
  }
  return null;
}

/**
 * `?gate=1` in the address: a refusal is answered with 403, so that a door controller which only
 * looks at the status code opens for valid members and stays shut for everyone else.
 */
async function answer(req: Request, found: ConnectedDevice, entry: DeviceEntry) {
  const refused = new URL(req.url).searchParams.get("gate") === "1" ? 403 : 200;
  const r = await recordDeviceEntry(found, entry);
  if (!r) return Response.json({ granted: false, reason: "member_not_found" }, { status: refused });
  return Response.json({ granted: r.granted, reason: r.reason ?? null, duplicate: !!r.duplicate, member: { number: r.client.memberNumber, name: r.client.name } }, { status: r.granted ? 200 : refused });
}

/** Finds the device behind the address, whatever the method. The address itself is the secret. */
async function guarded(ctx: RouteContext<"/api/access/[token]">, handle: (found: ConnectedDevice) => Promise<Response>) {
  const { token } = await ctx.params;
  if (token.length < 20 || token.length > 100) return Response.json({ error: "not_found" }, { status: 404 });
  try {
    const found = await findDevice({ token });
    // A kiosk key only lets members scan their own code: it cannot report entries by member number.
    if (!found || found.device.kind === "kiosk") return Response.json({ error: "not_found" }, { status: 404 });
    if (!found.writable) return Response.json({ error: "read_only" }, { status: 403 });
    await hitRateLimit("device", found.device.id, { max: 240, windowSec: 60 });
    return await handle(found);
  } catch (e) {
    if (isAppError(e)) return Response.json({ error: e.code }, { status: e.code === "rate_limited" ? 429 : 400 });
    await reportRequestError(e, { source: "api" });
    return Response.json({ error: "internal" }, { status: 500 });
  }
}

/** Entry reported by a terminal, its cloud service or any other system. */
export async function POST(req: Request, ctx: RouteContext<"/api/access/[token]">) {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return Response.json({ error: "too_large" }, { status: 413 });
  return guarded(ctx, async (found) => {
    const { kind } = found.device;
    const json = await eventJson(req).catch(() => null);
    if (kind === "hikvision" || kind === "dahua" || kind === "anviz") {
      const hik = kind === "hikvision" ? parseHikEvent(json) : null;
      const entries = kind === "dahua" ? parseDahuaEvents(json) : kind === "anviz" ? parseAnvizRecords(json) : hik ? [hik] : [];
      for (const e of entries) await recordDeviceEntry(found, e);
      // Heartbeats and failed attempts are acknowledged too, or they are resent forever. Anviz expects this exact body.
      return Response.json(kind === "anviz" ? { code: 200, msg: "success" } : { ok: true });
    }
    const body = (json ?? {}) as { member?: unknown; method?: unknown };
    const member = memberNumberOf(body.member);
    if (!member) return Response.json({ error: "invalid" }, { status: 400 });
    const method = body.method === "face" || body.method === "fingerprint" ? body.method : "device";
    return answer(req, found, { member, method, at: new Date() });
  });
}

/** Akuvox terminals, and controllers that can only open an address. */
export async function GET(req: Request, ctx: RouteContext<"/api/access/[token]">) {
  return guarded(ctx, async (found) => {
    if (found.device.kind !== "akuvox" && found.device.kind !== "other") return Response.json({ error: "method_not_allowed" }, { status: 405 });
    const entry = parseQueryEntry(new URL(req.url).searchParams);
    return entry ? answer(req, found, entry) : Response.json({ error: "invalid" }, { status: 400 });
  });
}
