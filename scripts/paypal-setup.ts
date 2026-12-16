/**
 * One-time PayPal setup for the platform subscription.
 * Creates the AtlasFit product, a monthly plan at a fixed EUR price and
 * (optionally) the webhook, then prints the env values to configure.
 *
 * Usage:
 *   PAYPAL_ENV=live PAYPAL_CLIENT_ID=… PAYPAL_CLIENT_SECRET=… \
 *   npm run paypal:setup -- --eur 27 [--webhook https://your-domain/api/paypal/webhook]
 *
 * Changing the price later = run again with a new --eur and put the new plan
 * id FIRST in PAYPAL_PLAN_ID (keep the old one after a comma so existing
 * subscribers stay recognised).
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

const args = process.argv.slice(2);
const arg = (k: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const live = process.env.PAYPAL_ENV === "live";
const base = live ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";

async function main() {
  const eur = arg("eur");
  if (!eur || !/^\d{1,4}(\.\d{1,2})?$/.test(eur)) throw new Error("Usage: npm run paypal:setup -- --eur 27 [--webhook https://…/api/paypal/webhook]");
  const webhook = arg("webhook");
  if (webhook && !/^https:\/\/[^/]+\/api\/paypal\/webhook$/.test(webhook)) throw new Error("--webhook must be https://<domain>/api/paypal/webhook");
  const id = process.env.PAYPAL_CLIENT_ID, secret = process.env.PAYPAL_CLIENT_SECRET;
  if (!id || !secret) throw new Error("PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET are required");

  const tok = await fetch(`${base}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  }).then((r) => r.json());
  if (!tok.access_token) throw new Error("PayPal authentication failed: check the client id/secret and PAYPAL_ENV");

  const api = async (path: string, body: unknown) => {
    const r = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${tok.access_token}`, "Content-Type": "application/json", "PayPal-Request-Id": crypto.randomUUID(), Prefer: "return=representation" },
      body: JSON.stringify(body),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(`${path} → ${r.status} ${JSON.stringify(j)}`);
    return j;
  };

  const product = await api("/v1/catalogs/products", {
    name: "AtlasFit",
    description: "AtlasFit gym management platform",
    type: "SERVICE",
    category: "SOFTWARE",
  });
  const plan = await api("/v1/billing/plans", {
    product_id: product.id,
    name: "AtlasFit Pro",
    description: "AtlasFit Pro, monthly",
    status: "ACTIVE",
    billing_cycles: [
      { frequency: { interval_unit: "MONTH", interval_count: 1 }, tenure_type: "REGULAR", sequence: 1, total_cycles: 0, pricing_scheme: { fixed_price: { value: eur, currency_code: "EUR" } } },
    ],
    payment_preferences: { auto_bill_outstanding: true, setup_fee_failure_action: "CANCEL", payment_failure_threshold: 3 },
  });
  console.log(`✔ ${live ? "LIVE" : "sandbox"} plan created: ${eur} EUR / month`);
  console.log(`PAYPAL_PLAN_ID=${plan.id}`);

  if (webhook) {
    const types = [
      "BILLING.SUBSCRIPTION.ACTIVATED",
      "BILLING.SUBSCRIPTION.UPDATED",
      "BILLING.SUBSCRIPTION.SUSPENDED",
      "BILLING.SUBSCRIPTION.CANCELLED",
      "BILLING.SUBSCRIPTION.EXPIRED",
      "BILLING.SUBSCRIPTION.RE-ACTIVATED",
      "BILLING.SUBSCRIPTION.PAYMENT.FAILED",
      "PAYMENT.SALE.COMPLETED",
      "PAYMENT.SALE.REFUNDED",
      "PAYMENT.SALE.REVERSED",
    ];
    const wh = await api("/v1/notifications/webhooks", { url: webhook, event_types: types.map((name) => ({ name })) });
    console.log(`PAYPAL_WEBHOOK_ID=${wh.id}`);
  }
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
