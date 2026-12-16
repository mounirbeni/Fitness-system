import { NextResponse, type NextRequest } from "next/server";
import { applySubscription } from "@/lib/billing";
import { subscriptionIdFromEvent } from "@/lib/billing-state";
import { getSubscription, PayPalError, paypalEnabled, verifyWebhook } from "@/lib/paypal";

export const dynamic = "force-dynamic";

const MAX_BODY = 128 * 1024;

/**
 * PayPal webhook. Every event must pass PayPal's signature verification, and
 * even then its payload is only used to know WHICH subscription changed: the
 * state itself is re-read from PayPal, so a forged or replayed event can do
 * nothing but trigger a harmless re-sync. Non-2xx makes PayPal retry.
 */
export async function POST(req: NextRequest) {
  if (!paypalEnabled()) return NextResponse.json({ error: "billing_disabled" }, { status: 503 });

  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY) return NextResponse.json({ error: "too_large" }, { status: 413 });
  const raw = await req.text();
  if (raw.length > MAX_BODY) return NextResponse.json({ error: "too_large" }, { status: 413 });

  let event: { id?: unknown; event_type?: unknown; resource?: unknown };
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }

  try {
    const verified = await verifyWebhook(req.headers, raw);
    if (verified === null) return NextResponse.json({ error: "webhook_not_configured" }, { status: 503 });
    if (!verified) return NextResponse.json({ error: "bad_signature" }, { status: 400 });

    const subId = subscriptionIdFromEvent(event);
    if (!subId) return NextResponse.json({ ok: true, ignored: true });

    const sub = await getSubscription(subId);
    const r = await applySubscription(sub, { source: "webhook" });
    return NextResponse.json({ ok: true, result: r.ok ? (r.changed ? "updated" : "unchanged") : r.reason });
  } catch (e) {
    if (e instanceof PayPalError && e.status === 404) return NextResponse.json({ ok: true, ignored: true });
    console.error("[paypal] webhook failed", event.event_type, e);
    return NextResponse.json({ error: "retry" }, { status: 500 });
  }
}
