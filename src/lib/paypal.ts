import "server-only";
import type { PayPalSubscription } from "./billing-state";
import { reportError } from "./error-report";

/**
 * Minimal PayPal REST client for the platform subscription (Subscriptions API v1).
 * Server-side only: credentials never reach the browser, and no PayPal script
 * runs on our pages — the owner is redirected to PayPal to approve.
 *
 * Env:
 *   PAYPAL_ENV            live | sandbox (default sandbox)
 *   PAYPAL_CLIENT_ID      REST app client id
 *   PAYPAL_CLIENT_SECRET  REST app secret
 *   PAYPAL_PLAN_ID        plan for new subscriptions; extra comma-separated ids
 *                         are older plans still accepted (after a price change)
 *   PAYPAL_WEBHOOK_ID     optional; when set, webhook signatures are verified
 *   PAYPAL_API_BASE       optional override (local mock server in tests)
 */

const SUB_ID = /^I-[A-Z0-9]{6,40}$/;
const PLAN_ID = /^P-[A-Z0-9]{6,40}$/;

export class PayPalError extends Error {
  constructor(
    public readonly status: number,
    public readonly issue: string,
    public readonly debugId?: string,
  ) {
    super(`PayPal ${status} ${issue}${debugId ? ` (debug_id ${debugId})` : ""}`);
    this.name = "PayPalError";
  }
}

/** PayPal does not know this subscription id (deleted, expired unapproved, or from another environment). */
export function isMissingSubscription(e: unknown) {
  return e instanceof PayPalError && e.status === 404;
}

function env() {
  const live = process.env.PAYPAL_ENV === "live";
  const planIds = (process.env.PAYPAL_PLAN_ID ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => PLAN_ID.test(s));
  return {
    live,
    base: process.env.PAYPAL_API_BASE?.replace(/\/+$/, "") || (live ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com"),
    clientId: process.env.PAYPAL_CLIENT_ID ?? "",
    secret: process.env.PAYPAL_CLIENT_SECRET ?? "",
    planIds,
    webhookId: process.env.PAYPAL_WEBHOOK_ID?.trim() || null,
  };
}

/** Whether platform billing is configured on this deployment. */
export function paypalEnabled() {
  const e = env();
  return Boolean(e.clientId && e.secret && e.planIds.length);
}

export function currentPlanId() {
  return env().planIds[0] ?? null;
}

/** Plans whose subscriptions we honour (current + legacy). */
export function isAcceptedPlan(planId: string | undefined) {
  return Boolean(planId && env().planIds.includes(planId));
}

export function isSubscriptionId(id: unknown): id is string {
  return typeof id === "string" && SUB_ID.test(id);
}

/* ---------------------------------------------------------------- */

let token: { value: string; exp: number; key: string } | null = null;

async function accessToken(force = false) {
  const e = env();
  const key = `${e.base}|${e.clientId}`;
  if (!force && token && token.key === key && token.exp > Date.now() + 60_000) return token.value;
  const res = await fetch(`${e.base}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${e.clientId}:${e.secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!res.ok) throw new PayPalError(res.status, "AUTHENTICATION_FAILURE");
  const j = (await res.json()) as { access_token: string; expires_in: number };
  token = { value: j.access_token, exp: Date.now() + j.expires_in * 1000, key };
  return token.value;
}

async function call<T>(path: string, init: { method?: string; body?: string; requestId?: string } = {}, retried = false): Promise<T> {
  const e = env();
  const res = await fetch(`${e.base}${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${await accessToken(retried)}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(init.requestId ? { "PayPal-Request-Id": init.requestId } : {}),
    },
    body: init.body,
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  if (res.status === 401 && !retried) return call<T>(path, init, true);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    /* non-JSON error page */
  }
  if (!res.ok) {
    const details = Array.isArray(json.details) ? (json.details[0] as { issue?: string } | undefined) : undefined;
    throw new PayPalError(res.status, String(details?.issue ?? json.name ?? "UNKNOWN"), typeof json.debug_id === "string" ? json.debug_id : undefined);
  }
  return json as T;
}

/* ---------------------------------------------------------------- */

const APPROVE_HOSTS = new Set(["www.paypal.com", "www.sandbox.paypal.com"]);

export async function createSubscription(opts: {
  gymId: string;
  startTime?: Date;
  returnUrl: string;
  cancelUrl: string;
  locale: string;
  email?: string;
}) {
  const planId = currentPlanId();
  if (!planId) throw new Error("PayPal plan not configured");
  const sub = await call<PayPalSubscription>("/v1/billing/subscriptions", {
    method: "POST",
    requestId: crypto.randomUUID(),
    body: JSON.stringify({
      plan_id: planId,
      custom_id: opts.gymId,
      ...(opts.startTime ? { start_time: opts.startTime.toISOString().replace(/\.\d{3}Z$/, "Z") } : {}),
      ...(opts.email ? { subscriber: { email_address: opts.email } } : {}),
      application_context: {
        brand_name: "MBNFit",
        locale: opts.locale === "en" ? "en-US" : "fr-FR",
        shipping_preference: "NO_SHIPPING",
        user_action: "SUBSCRIBE_NOW",
        payment_method: { payer_selected: "PAYPAL", payee_preferred: "IMMEDIATE_PAYMENT_REQUIRED" },
        return_url: opts.returnUrl,
        cancel_url: opts.cancelUrl,
      },
    }),
  });
  const approve = sub.links?.find((l) => l.rel === "approve")?.href;
  if (!approve || !isSubscriptionId(sub.id)) throw new PayPalError(502, "NO_APPROVE_LINK");
  const u = new URL(approve);
  // Never redirect anywhere but PayPal (the mock base is only used in tests).
  const allowed = process.env.PAYPAL_API_BASE ? u.origin === new URL(env().base).origin : u.protocol === "https:" && APPROVE_HOSTS.has(u.hostname);
  if (!allowed) throw new PayPalError(502, "UNEXPECTED_APPROVE_HOST");
  return { id: sub.id, approveUrl: u.toString() };
}

export async function getSubscription(id: string) {
  if (!isSubscriptionId(id)) throw new PayPalError(400, "INVALID_SUBSCRIPTION_ID");
  return call<PayPalSubscription>(`/v1/billing/subscriptions/${id}`);
}

export async function cancelSubscription(id: string, reason: string) {
  if (!isSubscriptionId(id)) throw new PayPalError(400, "INVALID_SUBSCRIPTION_ID");
  try {
    await call<void>(`/v1/billing/subscriptions/${id}/cancel`, {
      method: "POST",
      body: JSON.stringify({ reason: reason.slice(0, 127) || "Cancelled by the gym owner" }),
    });
  } catch (e) {
    // Already cancelled/expired: the goal is reached.
    if (e instanceof PayPalError && e.status === 422 && e.issue === "SUBSCRIPTION_STATUS_INVALID") return;
    throw e;
  }
}

let planCache: { id: string; at: number; price: { value: string; currency: string } | null } | null = null;

/** Monthly price of the current plan as PayPal will charge it (cached 1h). */
export async function currentPlanPrice() {
  const planId = currentPlanId();
  if (!planId || !paypalEnabled()) return null;
  if (planCache && planCache.id === planId && Date.now() - planCache.at < 3_600_000) return planCache.price;
  try {
    const plan = await call<{ billing_cycles?: { tenure_type: string; pricing_scheme?: { fixed_price?: { value: string; currency_code: string } } }[] }>(
      `/v1/billing/plans/${planId}`,
    );
    const p = plan.billing_cycles?.find((c) => c.tenure_type === "REGULAR")?.pricing_scheme?.fixed_price;
    const price = p ? { value: p.value, currency: p.currency_code } : null;
    planCache = { id: planId, at: Date.now(), price };
    return price;
  } catch (e) {
    await reportError(e, { source: "billing", level: "warning", context: { step: "plan_lookup", planId } });
    return planCache?.price ?? null;
  }
}

/**
 * Verifies a webhook with PayPal. The raw body is embedded verbatim: re-serialising
 * the parsed JSON can change it and make verification fail.
 */
export async function verifyWebhook(h: Headers, rawBody: string) {
  const webhookId = env().webhookId;
  if (!webhookId) return null; // not configured — caller decides
  const get = (k: string) => h.get(k) ?? "";
  const certUrl = get("paypal-cert-url");
  try {
    const u = new URL(certUrl);
    if (u.protocol !== "https:" || !(u.hostname === "api.paypal.com" || u.hostname.endsWith(".paypal.com"))) return false;
  } catch {
    return false;
  }
  const head = JSON.stringify({
    auth_algo: get("paypal-auth-algo"),
    cert_url: certUrl,
    transmission_id: get("paypal-transmission-id"),
    transmission_sig: get("paypal-transmission-sig"),
    transmission_time: get("paypal-transmission-time"),
    webhook_id: webhookId,
  });
  const body = `${head.slice(0, -1)},"webhook_event":${rawBody}}`;
  const r = await call<{ verification_status?: string }>("/v1/notifications/verify-webhook-signature", { method: "POST", body });
  return r.verification_status === "SUCCESS";
}
